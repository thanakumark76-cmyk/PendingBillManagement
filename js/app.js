(function () {
const {
  initStore, getStore, saveStore, getSession, clearSession, uid, logActivity,
  STATUS_LABELS, formatCurrency, formatDate, escapeHtml, exportCsv,
  exportJson, printHtml, changePassword
} = window.PendingBillStore;

let account;
let role;

async function persist(data) {
  try {
    await saveStore(data);
    return true;
  } catch (error) {
    showToast(error.message || 'Could not save to the shared database.', 'error');
    return false;
  }
}

initStore().then(() => {
  account = getSession();
  if (!account) {
    location.replace('./login.html');
    return;
  }
  role = account.role;
  const requiredPage = `${role}.html`;
  if (!location.pathname.toLowerCase().endsWith(requiredPage)) location.replace(`./${requiredPage}`);
  renderShell();
  load(location.hash.slice(1) || 'dashboard');
}).catch(error => {
  document.getElementById('app').innerHTML = `<div class="card"><div class="card-body"><div class="error-box" style="display:block">${escapeHtml(error.message||'Unable to start the application.')}</div></div></div>`;
});

const navByRole = {
  admin: [
    ['dashboard','Dashboard','&#9638;'], ['companies','Companies','&#127970;'],
    ['representatives','Representatives','&#9787;'], ['users','User Management','&#128101;'],
    ['invoices','Invoices','&#128196;'], ['delivery','Delivery Monitoring','&#128666;'],
    ['reports','Reports','&#128202;'], ['logs','Activity Logs','&#9679;'],
    ['password','Change Password','&#128274;'], ['backup','Backup','&#128190;'], ['logout','Logout','&#8637;']
  ],
  manager: [
    ['dashboard','Dashboard','&#9638;'], ['add','Add Pending Bill','&#43;'],
    ['invoices','All Pending Bills','&#128196;'], ['verification','Delivery Verification','&#10003;'],
    ['completed','Completed Bills','&#9989;'], ['reports','Reports','&#128202;'],
    ['password','Change Password','&#128274;'], ['logout','Logout','&#8637;']
  ],
  storekeeper: [
    ['dashboard','Dashboard','&#9638;'], ['pending','Delivery Pending','&#128230;'],
    ['ready','Ready for Delivery','&#128666;'], ['delivered','Delivered Invoices','&#10003;'],
    ['history','Delivery History','&#128337;'], ['password','Change Password','&#128274;'],
    ['logout','Logout','&#8637;']
  ],
  representative: [
    ['dashboard','Dashboard','&#9638;'], ['pending','My Pending Bills','&#128196;'],
    ['history','My Invoice History','&#128337;'], ['profile','My Profile','&#9787;'],
    ['password','Change Password','&#128274;'], ['logout','Logout','&#8637;']
  ]
};

function renderShell() {
  document.getElementById('app').innerHTML = `
    <aside id="sidebar" class="sidebar">
      <div class="sidebar-brand"><span>PB</span><span>Pending Bills</span></div>
      <ul class="nav-list">${navByRole[role].map((item,index)=>`
        <li class="nav-item"><button class="nav-button ${index===0?'active':''}" data-section="${item[0]}"><span>${item[2]}</span><span>${item[1]}</span></button></li>
      `).join('')}</ul>
    </aside>
    <div id="overlay" class="overlay"></div>
    <main class="main">
      <header class="topbar">
        <div style="display:flex;align-items:center;gap:8px"><button id="menuToggle" class="menu-toggle" aria-label="Menu">&#9776;</button><span class="topbar-title">${role[0].toUpperCase()+role.slice(1)} Dashboard</span></div>
        <div class="topbar-user"><div class="user-meta" style="text-align:right"><strong>${escapeHtml(account.fullName)}</strong><br><small>${escapeHtml(role)}</small></div><div class="avatar">${escapeHtml(account.fullName.charAt(0).toUpperCase())}</div></div>
      </header>
      <div id="content" class="content"></div>
    </main>`;
  document.getElementById('menuToggle').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
  document.getElementById('overlay').addEventListener('click',()=>document.getElementById('sidebar').classList.remove('open'));
  document.querySelectorAll('.nav-button').forEach(button=>button.addEventListener('click',()=>{
    if(button.dataset.section==='logout'){
      clearSession(); location.replace('./login.html'); return;
    }
    document.querySelectorAll('.nav-button').forEach(item=>item.classList.remove('active'));
    button.classList.add('active');
    document.getElementById('sidebar').classList.remove('open');
    location.hash=button.dataset.section;
    load(button.dataset.section);
  }));
}

function load(section) {
  const content=document.getElementById('content');
  if(section==='dashboard') content.innerHTML=dashboard();
  else if(section==='companies'&&role==='admin') content.innerHTML=companiesPage();
  else if(section==='representatives'&&role==='admin') content.innerHTML=representativesPage();
  else if(section==='users'&&role==='admin') content.innerHTML=userPage();
  else if(section==='invoices'&&role==='admin') content.innerHTML=invoicePage('all');
  else if(section==='delivery'&&role==='admin') content.innerHTML=deliveryPage(null,'Delivery Monitoring');
  else if(section==='reports') content.innerHTML=reportsPage();
  else if(section==='logs'&&role==='admin') content.innerHTML=logsPage();
  else if(section==='backup'&&role==='admin') content.innerHTML=backupPage();
  else if(section==='add'&&role==='manager') content.innerHTML=addInvoicePage();
  else if(section==='invoices'&&role==='manager') content.innerHTML=invoicePage('active');
  else if(section==='completed'&&role==='manager') content.innerHTML=invoicePage('completed');
  else if(section==='verification'&&role==='manager') content.innerHTML=verificationPage();
  else if(section==='pending'&&role==='storekeeper') content.innerHTML=deliveryPage('PENDING','Delivery Pending');
  else if(section==='ready'&&role==='storekeeper') content.innerHTML=deliveryPage('READY_FOR_DELIVERY','Ready for Delivery');
  else if(section==='delivered'&&role==='storekeeper') content.innerHTML=deliveryPage('DELIVERED_WAITING_CONFIRMATION','Delivered Invoices');
  else if(section==='history'&&role==='storekeeper') content.innerHTML=deliveryPage(null,'Delivery History');
  else if(section==='pending'&&role==='representative') content.innerHTML=representativeInvoices(false);
  else if(section==='history'&&role==='representative') content.innerHTML=representativeInvoices(true);
  else if(section==='profile'&&role==='representative') content.innerHTML=profilePage();
  else if(section==='password') content.innerHTML=passwordPage();
  else content.innerHTML=dashboard();
  bindSectionEvents(section);
}

function statCards(items) {
  return `<div class="grid-cards">${items.map(item=>`<article class="stat-card"><small>${escapeHtml(item.label)}</small><div class="stat-value">${item.value}</div></article>`).join('')}</div>`;
}

function dashboard() {
  const data=getStore();
  const invoices=data.invoices;
  const active=invoices.filter(invoice=>invoice.status!== 'COMPLETED');
  if(role==='representative') {
    const mine=invoices.filter(invoice=>invoice.representativeId===account.id);
    const mineActive=mine.filter(invoice=>invoice.status!== 'COMPLETED');
    return `<h1 class="page-title">Dashboard</h1>${statCards([
      {label:'My Pending Invoices',value:mineActive.length},
      {label:'My Pending Amount',value:formatCurrency(mineActive.reduce((sum,item)=>sum+Number(item.billAmount),0))},
      {label:'Pending Delivery',value:mineActive.filter(i=>i.status==='PENDING').length},
      {label:'Ready for Delivery',value:mineActive.filter(i=>i.status==='READY_FOR_DELIVERY').length},
      {label:'Awaiting Confirmation',value:mineActive.filter(i=>i.status==='DELIVERED_WAITING_CONFIRMATION').length},
      {label:'Delivery Rejected',value:mineActive.filter(i=>i.status==='DELIVERY_REJECTED').length},
      {label:'Completed Invoices',value:mine.filter(i=>i.status==='COMPLETED').length}
    ])}`;
  }
  if(role==='storekeeper') {
    return `<h1 class="page-title">Dashboard</h1>${statCards([
      {label:'Invoices to Process',value:active.length},
      {label:'Pending Delivery',value:active.filter(i=>i.status==='PENDING').length},
      {label:'Ready for Delivery',value:active.filter(i=>i.status==='READY_FOR_DELIVERY').length},
      {label:'Awaiting Confirmation',value:active.filter(i=>i.status==='DELIVERED_WAITING_CONFIRMATION').length},
      {label:'Delivery Rejected',value:active.filter(i=>i.status==='DELIVERY_REJECTED').length}
    ])}`;
  }
  if(role==='manager') {
    return `<h1 class="page-title">Dashboard</h1>${statCards([
      {label:'Active Pending Invoices',value:active.length},
      {label:'Pending Amount',value:formatCurrency(active.reduce((sum,i)=>sum+Number(i.billAmount),0))},
      {label:'Pending Delivery',value:active.filter(i=>i.status==='PENDING').length},
      {label:'Ready for Delivery',value:active.filter(i=>i.status==='READY_FOR_DELIVERY').length},
      {label:'Awaiting Confirmation',value:active.filter(i=>i.status==='DELIVERED_WAITING_CONFIRMATION').length},
      {label:'Delivery Rejected',value:active.filter(i=>i.status==='DELIVERY_REJECTED').length},
      {label:'Completed Invoices',value:invoices.filter(i=>i.status==='COMPLETED').length}
    ])}`;
  }
  return `<h1 class="page-title">Dashboard</h1>${statCards([
    {label:'Total Companies',value:data.companies.length},
    {label:'Total Representatives',value:data.accounts.filter(a=>a.role==='representative').length},
    {label:'Total Managers',value:data.accounts.filter(a=>a.role==='manager').length},
    {label:'Total Storekeepers',value:data.accounts.filter(a=>a.role==='storekeeper').length},
    {label:'Active Invoices',value:active.length},
    {label:'Pending Amount',value:formatCurrency(active.reduce((sum,i)=>sum+Number(i.billAmount),0))},
    {label:'Awaiting Confirmation',value:active.filter(i=>i.status==='DELIVERED_WAITING_CONFIRMATION').length},
    {label:'Completed Invoices',value:invoices.filter(i=>i.status==='COMPLETED').length}
  ])}${logsTable(8)}`;
}

function showToast(message, type='success') {
  let container=document.querySelector('.toast-container');
  if(!container){container=document.createElement('div');container.className='toast-container';document.body.append(container)}
  const toast=document.createElement('div');toast.className=`toast ${type}`;toast.textContent=message;container.append(toast);
  setTimeout(()=>toast.remove(),4000);
}

function modal(title, body, footer='') {
  document.querySelector('.modal-backdrop')?.remove();
  document.body.insertAdjacentHTML('beforeend',`<div class="modal-backdrop open"><div class="modal"><div class="modal-header"><h3>${title}</h3><button id="closeModal" class="select-action">&times;</button></div><div class="modal-body">${body}</div><div class="modal-footer">${footer}</div></div></div>`);
  const backdrop=document.querySelector('.modal-backdrop');
  backdrop.querySelector('#closeModal').onclick=()=>backdrop.remove();
  backdrop.addEventListener('click',event=>{if(event.target===backdrop)backdrop.remove()});
  return backdrop;
}

function statusBadge(status) {
  const className=status.toLowerCase().replaceAll('_','-');
  return `<span class="status-badge ${className}">${STATUS_LABELS[status]||status}</span>`;
}

function accountName(id) {
  const account=getStore().accounts.find(item=>item.id===id);
  return account?.fullName||'-';
}

function companyName(id) {
  return getStore().companies.find(item=>item.id===id)?.companyName||'-';
}

function representativeName(id) {
  return accountName(id);
}

function bindSectionEvents(section) {
  if(section==='companies') bindCompanies();
  if(section==='representatives') bindRepresentatives();
  if(section==='users') bindUsers();
  if(section==='invoices'||section==='completed') bindInvoices();
  if(section==='add') bindAddInvoice();
  if(section==='verification') bindVerification();
  if(section==='pending'||section==='ready'||section==='delivered'||section==='history') bindDelivery();
  if(section==='reports') bindReports();
  if(section==='backup') bindBackup();
  if(section==='password') bindPassword();
  if(section==='profile') bindProfile();
  document.querySelectorAll('[data-search]').forEach(input=>{
    input.addEventListener('input',()=>filterTable(input.dataset.search));
  });
}

function filterTable(selector) {
  const input=document.querySelector(`[data-search="${selector}"]`);
  const search=input.value.trim().toLowerCase();
  document.querySelectorAll(`${selector==='companySearch'?'#companyRows tr':'tbody tr'}`).forEach(row=>{
    row.style.display=row.textContent.toLowerCase().includes(search)?'':'none';
  });
}

function tableInvoiceRows(invoices) {
  if(!invoices.length)return '<div class="empty-state">No invoices found.</div>';
  return `<div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Date</th><th>Company</th><th>Representative</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>${invoices.map(invoice=>`
    <tr><td><strong>${escapeHtml(invoice.invoiceNumber)}</strong></td><td>${formatDate(invoice.invoiceDate)}</td><td>${escapeHtml(companyName(invoice.companyId))}</td><td>${escapeHtml(representativeName(invoice.representativeId))}</td><td>${formatCurrency(invoice.billAmount)}</td><td>${statusBadge(invoice.status)}</td><td><button class="select-action view-invoice" data-id="${invoice.id}">View</button>${role==='manager'&&invoice.status==='PENDING'?` <button class="select-action edit-invoice" data-id="${invoice.id}">Edit</button>`:''}</td></tr>
  `).join('')}</tbody></table></div>`;
}

function viewInvoice(id) {
  const data=getStore();
  const invoice=data.invoices.find(item=>item.id===id);
  if(!invoice)return;
  const updates=data.deliveryUpdates.filter(item=>item.invoiceId===id);
  modal(`Invoice ${escapeHtml(invoice.invoiceNumber)}`,`
    <div class="detail-grid">
      <div><small>Company</small><strong>${escapeHtml(companyName(invoice.companyId))}</strong></div>
      <div><small>Representative</small><strong>${escapeHtml(representativeName(invoice.representativeId))}</strong></div>
      <div><small>Bill amount</small><strong>${formatCurrency(invoice.billAmount)}</strong></div>
      <div><small>Invoice date</small><strong>${formatDate(invoice.invoiceDate)}</strong></div>
      <div><small>Status</small><strong>${STATUS_LABELS[invoice.status]}</strong></div>
      <div><small>Created by</small><strong>${escapeHtml(accountName(invoice.createdBy))}</strong></div>
      <div class="full"><small>Description</small><strong>${escapeHtml(invoice.description||'-')}</strong></div>
      <div class="full"><small>Remarks</small><strong>${escapeHtml(invoice.remarks||'-')}</strong></div>
    </div>
    ${updates.length?`<h4>Status history</h4><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Status</th><th>Updated by</th><th>Remarks</th></tr></thead><tbody>${updates.map(update=>`<tr><td>${formatDate(update.createdAt)}</td><td>${STATUS_LABELS[update.newStatus]}</td><td>${escapeHtml(accountName(update.updatedBy))}</td><td>${escapeHtml(update.remarks||'-')}</td></tr>`).join('')}</tbody></table></div>`:''}
  `);
}

function companiesPage() {
  const data=getStore();
  return `<div class="card"><div class="card-header"><h2>Company Management</h2><button id="addCompany" class="btn btn-primary">+ Add Company</button></div><div class="card-body">
    <div class="toolbar"><div class="field search"><label>Search</label><input data-search="companySearch" id="companySearch" placeholder="Name or code"></div></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Code</th><th>Contact</th><th>Status</th><th>Pending Amount</th><th>Action</th></tr></thead><tbody id="companyRows">${data.companies.map(company=>{
      const active=data.invoices.filter(i=>i.companyId===company.id&&i.status!== 'COMPLETED');
      const amount=active.reduce((sum,i)=>sum+Number(i.billAmount),0);
      return `<tr><td><strong>${escapeHtml(company.companyName)}</strong></td><td>${escapeHtml(company.companyCode)}</td><td>${escapeHtml(company.contactNumber||'-')}</td><td><span class="status-badge ${company.isActive?'completed':'delivery-rejected'}">${company.isActive?'Active':'Inactive'}</span></td><td>${formatCurrency(amount)}</td><td><button class="select-action edit-company" data-id="${company.id}">Edit</button></td></tr>`;
    }).join('')}</tbody></table></div></div></div>`;
}

function bindCompanies() {
  document.getElementById('addCompany')?.addEventListener('click',()=>openCompanyModal());
  document.querySelectorAll('.edit-company').forEach(button=>button.addEventListener('click',()=>openCompanyModal(button.dataset.id)));
}

function openCompanyModal(id=null) {
  const data=getStore();
  const company=id?data.companies.find(item=>item.id===id):{companyName:'',companyCode:'',contactNumber:'',address:'',isActive:true};
  const backdrop=modal(id?'Edit Company':'Add Company',`<form id="companyForm" class="form-grid">
    <div class="field"><label>Company Name *</label><input name="companyName" value="${escapeHtml(company.companyName)}" required></div>
    <div class="field"><label>Company Code *</label><input name="companyCode" value="${escapeHtml(company.companyCode)}" required></div>
    <div class="field full"><label>Contact Number</label><input name="contactNumber" value="${escapeHtml(company.contactNumber||'')}"></div>
    <div class="field full"><label>Address</label><textarea name="address" rows="3">${escapeHtml(company.address||'')}</textarea></div>
    <div class="field"><label>Status</label><select name="isActive"><option value="true" ${company.isActive?'selected':''}>Active</option><option value="false" ${!company.isActive?'selected':''}>Inactive</option></select></div>
  </form>`,`<button id="cancelCompany" class="btn btn-secondary">Cancel</button><button id="saveCompany" class="btn btn-primary">Save Company</button>`);
  backdrop.querySelector('#cancelCompany').onclick=()=>backdrop.remove();
  backdrop.querySelector('#saveCompany').onclick=async()=>{
    const form=backdrop.querySelector('#companyForm');
    if(!form.reportValidity())return;
    const values=Object.fromEntries(new FormData(form));values.isActive=values.isActive==='true';
    const data=getStore();
    if(data.companies.some(item=>item.id!==id&&item.companyCode.toLowerCase()===values.companyCode.trim().toLowerCase())){showToast('Company code must be unique.','error');return}
    if(id){
      Object.assign(data.companies.find(item=>item.id===id),values);
      logActivity(data,account.id,'Admin edited company',id,values);
    }else{
      const record={id:uid('company'),...values};data.companies.push(record);
      logActivity(data,account.id,'Admin created company',record.id,values);
    }
    if(!await persist(data))return;
    showToast(id?'Company updated.':'Company created.');backdrop.remove();load('companies');
  };
}

function userPage() {
  const data=getStore();
  return `<div class="card"><div class="card-header"><h2>User Management</h2><button id="addUser" class="btn btn-primary">+ Create Account</button></div><div class="card-body">
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Company</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.accounts.map(user=>`
      <tr><td>${escapeHtml(user.fullName)}</td><td>${escapeHtml(user.username)}</td><td>${escapeHtml(user.role)}</td><td>${escapeHtml(user.companyId?companyName(user.companyId):'-')}</td><td><span class="status-badge ${user.isActive?'completed':'delivery-rejected'}">${user.isActive?'Active':'Inactive'}</span></td><td>${user.role==='admin'?'-':`<button class="select-action toggle-user" data-id="${user.id}">${user.isActive?'Deactivate':'Activate'}</button>${user.role==='representative'?` <button class="select-action change-rep-company" data-id="${user.id}">Change Company</button>`:''}`}</td></tr>
    `).join('')}</tbody></table></div></div></div>`;
}

function bindUsers() {
  document.getElementById('addUser')?.addEventListener('click',openUserModal);
  document.querySelectorAll('.toggle-user').forEach(button=>button.addEventListener('click',async()=>{
    if(!confirm('Change this account status?'))return;
    const data=getStore();const user=data.accounts.find(item=>item.id===button.dataset.id);user.isActive=!user.isActive;
    logActivity(data,account.id,'Admin changed account status',user.id,{isActive:user.isActive});
    if(!await persist(data))return;
    showToast('Account status updated.');load('users');
  }));
  document.querySelectorAll('.change-rep-company').forEach(button=>button.addEventListener('click',()=>openRepresentativeAllocation(button.dataset.id)));
}

async function openUserModal() {
  const data=getStore();
  const backdrop=modal('Create User Account',`<form id="userForm" class="form-grid">
    <div class="field"><label>Full Name *</label><input name="fullName" required></div>
    <div class="field"><label>Username *</label><input name="username" required></div>
    <div class="field"><label>Temporary Password *</label><input name="password" type="password" minlength="8" required></div>
    <div class="field"><label>Phone</label><input name="phone"></div>
    <div class="field"><label>Role *</label><select name="role" id="userRole" required><option value="">Select role</option><option value="manager">Manager</option><option value="storekeeper">Storekeeper</option><option value="representative">Representative</option></select></div>
    <div class="field full" id="repCompany" style="display:none"><label>Company *</label><select name="companyId">${data.companies.filter(c=>c.isActive).map(c=>`<option value="${c.id}">${escapeHtml(c.companyName)}</option>`).join('')}</select></div>
  </form>`,`<button id="cancelUser" class="btn btn-secondary">Cancel</button><button id="saveUser" class="btn btn-primary">Create Account</button>`);
  backdrop.querySelector('#userRole').addEventListener('change',event=>backdrop.querySelector('#repCompany').style.display=event.target.value==='representative'?'':'none');
  backdrop.querySelector('#cancelUser').onclick=()=>backdrop.remove();
  backdrop.querySelector('#saveUser').onclick=async()=>{
    const form=backdrop.querySelector('#userForm');if(!form.reportValidity())return;
    const values=Object.fromEntries(new FormData(form));
    const data=getStore();
    if(values.password.length<8){showToast('Password must be at least 8 characters.','error');return}
    if(data.accounts.some(item=>item.username.toLowerCase()===values.username.trim().toLowerCase())){showToast('Username must be unique.','error');return}
    if(values.role==='representative'&&!values.companyId){showToast('Representative company is required.','error');return}
    const salt=crypto.randomUUID();
    const encoder=new TextEncoder();
    const key=await crypto.subtle.importKey('raw',encoder.encode(values.password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256);
    const passwordHash=Array.from(new Uint8Array(bits)).map(byte=>byte.toString(16).padStart(2,'0')).join('');
    const user={id:uid('user'),fullName:values.fullName.trim(),username:values.username.trim(),phone:values.phone||'',role:values.role,isActive:true,companyId:values.role==='representative'?values.companyId:null,salt,passwordHash};
    data.accounts.push(user);logActivity(data,account.id,`Admin created ${values.role}`,user.id,{username:user.username,companyId:user.companyId});
    if(!await persist(data))return;
    showToast('User account created.');backdrop.remove();load('users');
  };
}

function representativesPage() {
  const data=getStore();
  return `<div class="card"><div class="card-header"><h2>Representative Management</h2><button id="addRepresentative" class="btn btn-primary">+ Add Representative</button></div><div class="card-body">
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Username</th><th>Company</th><th>Phone</th><th>Status</th><th>Action</th></tr></thead><tbody>${data.accounts.filter(user=>user.role==='representative').map(user=>`
      <tr><td>${escapeHtml(user.fullName)}</td><td>${escapeHtml(user.username)}</td><td>${escapeHtml(companyName(user.companyId))}</td><td>${escapeHtml(user.phone||'-')}</td><td><span class="status-badge ${user.isActive?'completed':'delivery-rejected'}">${user.isActive?'Active':'Inactive'}</span></td><td><button class="select-action change-rep-company" data-id="${user.id}">Change Company</button></td></tr>
    `).join('')}</tbody></table></div></div></div>`;
}

function bindRepresentatives() {
  document.getElementById('addRepresentative')?.addEventListener('click',openUserModal);
  document.querySelectorAll('.change-rep-company').forEach(button=>button.addEventListener('click',()=>openRepresentativeAllocation(button.dataset.id)));
}

function openRepresentativeAllocation(representativeId) {
  const data=getStore();
  const rep=data.accounts.find(item=>item.id===representativeId);
  const backdrop=modal('Change Representative Company',`<div class="field"><label>Company *</label><select id="representativeCompany">${data.companies.filter(c=>c.isActive).map(c=>`<option value="${c.id}" ${rep.companyId===c.id?'selected':''}>${escapeHtml(c.companyName)}</option>`).join('')}</select></div>`,`<button id="cancelAllocation" class="btn btn-secondary">Cancel</button><button id="saveAllocation" class="btn btn-primary">Save Allocation</button>`);
  backdrop.querySelector('#cancelAllocation').onclick=()=>backdrop.remove();
  backdrop.querySelector('#saveAllocation').onclick=async()=>{
    rep.companyId=backdrop.querySelector('#representativeCompany').value;
    logActivity(data,account.id,'Admin allocated representative',rep.id,{companyId:rep.companyId});
    if(!await persist(data))return;
    showToast('Representative company updated.');backdrop.remove();load('representatives');
  };
}

function invoicePage(mode) {
  const data=getStore();
  let invoices=data.invoices;
  if(role==='manager'&&mode==='active')invoices=invoices.filter(i=>i.status!== 'COMPLETED');
  if(mode==='completed')invoices=invoices.filter(i=>i.status==='COMPLETED');
  return `<div class="card"><div class="card-header"><h2>${mode==='completed'?'Completed Bills':'All Invoices'}</h2><button id="exportInvoices" class="btn btn-secondary">Export CSV</button></div><div class="card-body">
    <div class="toolbar"><div class="field search"><label>Search</label><input id="invoiceSearch" placeholder="Invoice, company or representative"></div></div>
    <div id="invoiceRows">${tableInvoiceRows(invoices)}</div></div></div>`;
}

function bindInvoices() {
  document.querySelector('#exportInvoices')?.addEventListener('click',()=>{
    const data=getStore();const rows=data.invoices.map(i=>({Invoice:i.invoiceNumber,Date:i.invoiceDate,Company:companyName(i.companyId),Representative:representativeName(i.representativeId),Amount:i.billAmount,Status:STATUS_LABELS[i.status]}));exportCsv('invoices.csv',rows);
  });
  document.querySelector('#invoiceSearch')?.addEventListener('input',event=>{
    const search=event.target.value.trim().toLowerCase();
    document.querySelectorAll('#invoiceRows tbody tr').forEach(row=>row.style.display=row.textContent.toLowerCase().includes(search)?'':'none');
  });
  document.querySelectorAll('.view-invoice').forEach(button=>button.addEventListener('click',()=>viewInvoice(button.dataset.id)));
  document.querySelectorAll('.edit-invoice').forEach(button=>button.addEventListener('click',()=>editInvoice(button.dataset.id)));
}

function addInvoicePage() {
  const data=getStore();
  return `<div class="card"><div class="card-header"><h2>Add Pending Bill</h2></div><div class="card-body"><form id="invoiceForm" class="form-grid">
    <div class="field"><label>Company Name *</label><select id="companySelect" name="companyId" required><option value="">Select company</option>${data.companies.filter(c=>c.isActive).map(c=>`<option value="${c.id}">${escapeHtml(c.companyName)}</option>`).join('')}</select></div>
    <div class="field"><label>Invoice Number *</label><input name="invoiceNumber" required></div>
    <div class="field"><label>Invoice Date *</label><input name="invoiceDate" type="date" required></div>
    <div class="field"><label>Representative Name *</label><select id="representativeSelect" name="representativeId" required><option value="">Select representative</option></select></div>
    <div class="field"><label>Bill Amount (LKR) *</label><input name="billAmount" type="number" min="0.01" step="0.01" required></div>
    <div class="field full"><label>Description</label><textarea name="description" rows="3"></textarea></div>
    <div class="field full"><label>Remarks</label><textarea name="remarks" rows="2"></textarea></div>
    <div class="full"><button id="saveInvoice" class="btn btn-primary" type="submit">Save Invoice</button> <button id="clearInvoice" class="btn btn-secondary" type="button">Clear Form</button></div>
  </form></div></div>`;
}

function bindAddInvoice() {
  const data=getStore();
  const companySelect=document.querySelector('#companySelect');
  companySelect.addEventListener('change',()=>{
    const reps=data.accounts.filter(user=>user.role==='representative'&&user.isActive&&user.companyId===companySelect.value);
    document.querySelector('#representativeSelect').innerHTML='<option value="">Select representative</option>'+reps.map(rep=>`<option value="${rep.id}">${escapeHtml(rep.fullName)}</option>`).join('');
  });
  document.querySelector('#clearInvoice').addEventListener('click',()=>document.querySelector('#invoiceForm').reset());
  document.querySelector('#invoiceForm').addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget;if(!form.reportValidity())return;
    const values=Object.fromEntries(new FormData(form));values.billAmount=Number(values.billAmount);
    const data=getStore();
    if(values.billAmount<=0){showToast('Bill amount must be greater than zero.','error');return}
    if(data.invoices.some(i=>i.companyId===values.companyId&&i.invoiceNumber.trim().toLowerCase()===values.invoiceNumber.trim().toLowerCase())){showToast('Invoice number already exists for this company.','error');return}
    const rep=data.accounts.find(r=>r.id===values.representativeId);
    if(!rep||!rep.isActive||rep.companyId!==values.companyId){showToast('Representative is not allocated to this company.','error');return}
    const invoice={id:uid('invoice'),companyId:values.companyId,invoiceNumber:values.invoiceNumber.trim(),invoiceDate:values.invoiceDate,representativeId:values.representativeId,billAmount:values.billAmount,description:values.description||'',remarks:values.remarks||'',status:'PENDING',createdBy:account.id,createdAt:new Date().toISOString(),completedAt:null,completedBy:null};
    data.invoices.push(invoice);logActivity(data,account.id,'Manager created invoice',invoice.id,{invoiceNumber:invoice.invoiceNumber,billAmount:invoice.billAmount});
    if(!await persist(data))return;
    showToast('Invoice saved successfully.');form.reset();
  });
}

function editInvoice(id) {
  const data=getStore();const invoice=data.invoices.find(item=>item.id===id);
  if(!invoice||invoice.status!== 'PENDING'){showToast('This invoice can no longer be edited.','error');return}
  const backdrop=modal('Edit Invoice',`<form id="editInvoiceForm" class="form-grid">
    <div class="field"><label>Invoice Number *</label><input name="invoiceNumber" value="${escapeHtml(invoice.invoiceNumber)}" required></div>
    <div class="field"><label>Invoice Date *</label><input name="invoiceDate" type="date" value="${invoice.invoiceDate}" required></div>
    <div class="field"><label>Bill Amount *</label><input name="billAmount" type="number" min="0.01" step="0.01" value="${invoice.billAmount}" required></div>
    <div class="field full"><label>Description</label><textarea name="description" rows="3">${escapeHtml(invoice.description||'')}</textarea></div>
  </form>`,`<button id="cancelEdit" class="btn btn-secondary">Cancel</button><button id="saveEdit" class="btn btn-primary">Save Changes</button>`);
  backdrop.querySelector('#cancelEdit').onclick=()=>backdrop.remove();
  backdrop.querySelector('#saveEdit').onclick=async()=>{
    const values=Object.fromEntries(new FormData(backdrop.querySelector('#editInvoiceForm')));
    values.billAmount=Number(values.billAmount);
    if(values.billAmount<=0){showToast('Bill amount must be greater than zero.','error');return}
    if(data.invoices.some(i=>i.id!==id&&i.companyId===invoice.companyId&&i.invoiceNumber.toLowerCase()===values.invoiceNumber.trim().toLowerCase())){showToast('Duplicate invoice number.','error');return}
    Object.assign(invoice,values);logActivity(data,account.id,'Manager edited invoice',invoice.id,values);
    if(!await persist(data))return;
    showToast('Invoice updated.');backdrop.remove();load(location.hash.slice(1)||'invoices');
  };
}

function deliveryPage(status,title) {
  let data=getStore();
  let invoices=data.invoices;
  if(status)invoices=invoices.filter(i=>i.status===status);
  return `<div class="card"><div class="card-header"><h2>${title}</h2></div><div class="card-body">${tableInvoiceRows(invoices)}</div></div>`;
}

function bindDelivery() {
  document.querySelectorAll('.view-invoice').forEach(button=>button.addEventListener('click',()=>viewInvoice(button.dataset.id)));
  if(role==='storekeeper'){
    document.querySelectorAll('#content tbody tr').forEach(row=>{
      const view=row.querySelector('.view-invoice');if(!view)return;
      const td=view.parentElement;td.insertAdjacentHTML('beforeend',` <button class="select-action update-delivery" data-id="${view.dataset.id}">Update</button>`);
    });
  }
  document.querySelectorAll('.update-delivery').forEach(button=>button.addEventListener('click',()=>openDeliveryUpdate(button.dataset.id)));
}

function openDeliveryUpdate(id) {
  const data=getStore();const invoice=data.invoices.find(item=>item.id===id);
  const options=invoice.status==='PENDING'?'READY_FOR_DELIVERY':invoice.status==='READY_FOR_DELIVERY'||invoice.status==='DELIVERY_REJECTED'?'DELIVERED_WAITING_CONFIRMATION':'';
  if(!options){showToast('This delivery cannot be updated now.','error');return}
  const backdrop=modal('Update Delivery',`<form id="deliveryForm" class="form-grid">
    <div class="field full"><label>Delivery Status *</label><select name="newStatus">${options==='READY_FOR_DELIVERY'?'<option value="READY_FOR_DELIVERY">Ready for Delivery</option>':'<option value="DELIVERED_WAITING_CONFIRMATION">Delivered - Waiting for Manager Confirmation</option>'}</select></div>
    <div class="field"><label>Delivery Date</label><input name="deliveryDate" type="date"></div>
    <div class="field full"><label>Delivery Remarks</label><textarea name="remarks" rows="3"></textarea></div>
  </form>`,`<button id="cancelDelivery" class="btn btn-secondary">Cancel</button><button id="saveDelivery" class="btn btn-primary">Update</button>`);
  backdrop.querySelector('#cancelDelivery').onclick=()=>backdrop.remove();
  backdrop.querySelector('#saveDelivery').onclick=async()=>{
    const values=Object.fromEntries(new FormData(backdrop.querySelector('#deliveryForm')));
    const previous=invoice.status;invoice.status=values.newStatus;invoice.remarks=values.remarks||invoice.remarks;
    data.deliveryUpdates.push({id:uid('update'),invoiceId:id,updatedBy:account.id,previousStatus:previous,newStatus:values.newStatus,remarks:values.remarks||'',deliveryDate:values.deliveryDate||null,createdAt:new Date().toISOString()});
    logActivity(data,account.id,'Storekeeper updated delivery',id,{previousStatus:previous,newStatus:values.newStatus,remarks:values.remarks});
    if(!await persist(data))return;
    showToast('Delivery status updated.');backdrop.remove();load(location.hash.slice(1)||'pending');
  };
}

function verificationPage() {
  const data=getStore();
  const invoices=data.invoices.filter(i=>i.status==='DELIVERED_WAITING_CONFIRMATION');
  return `<div class="card"><div class="card-header"><h2>Delivery Verification</h2></div><div class="card-body">${tableInvoiceRows(invoices)}</div></div>`;
}

function bindVerification() {
  document.querySelectorAll('.view-invoice').forEach(button=>{
    const td=button.parentElement;
    td.insertAdjacentHTML('beforeend',` <button class="select-action verify-invoice" data-id="${button.dataset.id}">Verify</button>`);
  });
  document.querySelectorAll('.verify-invoice').forEach(button=>button.addEventListener('click',()=>openVerification(button.dataset.id)));
}

function openVerification(id) {
  const backdrop=modal('Verify Delivery','<div class="field full"><label>Confirmation / Rejection Remarks</label><textarea id="verifyRemarks" rows="3"></textarea></div>','<button id="rejectDelivery" class="btn btn-danger">Reject</button><button id="confirmDelivery" class="btn btn-success">Confirm Delivery</button>');
  backdrop.querySelector('#rejectDelivery').onclick=()=>{
    const remarks=backdrop.querySelector('#verifyRemarks').value.trim();
    if(!remarks){showToast('Rejection remarks are required.','error');return}
    verifyInvoice(id,false,remarks);backdrop.remove();
  };
  backdrop.querySelector('#confirmDelivery').onclick=()=>{
    verifyInvoice(id,true,backdrop.querySelector('#verifyRemarks').value.trim());backdrop.remove();
  };
}

async function verifyInvoice(id,confirm,remarks) {
  const data=getStore();const invoice=data.invoices.find(item=>item.id===id);
  if(invoice.status!== 'DELIVERED_WAITING_CONFIRMATION')return;
  const previous=invoice.status;
  if(confirm){
    invoice.status='COMPLETED';invoice.completedAt=new Date().toISOString();invoice.completedBy=account.id;
    logActivity(data,account.id,'Manager confirmed delivery',id,{remarks});
  }else{
    invoice.status='DELIVERY_REJECTED';
    logActivity(data,account.id,'Manager rejected delivery',id,{remarks});
  }
  data.deliveryUpdates.push({id:uid('update'),invoiceId:id,updatedBy:account.id,previousStatus:previous,newStatus:invoice.status,remarks,deliveryDate:null,createdAt:new Date().toISOString()});
  if(!await persist(data))return;
  showToast(confirm?'Delivery confirmed.':'Delivery rejected.');load('verification');
}

function representativeInvoices(history) {
  let rows=getStore().invoices.filter(i=>i.representativeId===account.id);
  rows=history?rows.filter(i=>i.status==='COMPLETED'):rows.filter(i=>i.status!== 'COMPLETED');
  return `<div class="card"><div class="card-header"><h2>${history?'My Invoice History':'My Pending Bills'}</h2></div><div class="card-body">${tableInvoiceRows(rows)}</div></div>`;
}

function bindProfile() {}

function profilePage() {
  return `<div class="card"><div class="card-header"><h2>My Profile</h2></div><div class="card-body"><div class="detail-grid">
    <div><small>Full Name</small><strong>${escapeHtml(account.fullName)}</strong></div><div><small>Username</small><strong>${escapeHtml(account.username)}</strong></div>
    <div><small>Role</small><strong>Representative</strong></div><div><small>Phone</small><strong>${escapeHtml(account.phone||'-')}</strong></div>
  </div></div></div>`;
}

function passwordPage() {
  return `<div class="card"><div class="card-header"><h2>Change Password</h2></div><div class="card-body"><form id="passwordForm" style="max-width:420px">
    <div class="field"><label>New Password</label><input id="newPassword" type="password" minlength="8" required></div>
    <div class="field"><label>Confirm Password</label><input id="confirmPassword" type="password" minlength="8" required></div>
    <button class="btn btn-primary" type="submit">Change Password</button>
  </form></div></div>`;
}

function bindPassword() {
  document.querySelector('#passwordForm').addEventListener('submit',async event=>{
    event.preventDefault();
    const password=document.querySelector('#newPassword').value;
    if(password!==document.querySelector('#confirmPassword').value){showToast('Passwords do not match.','error');return}
    if(password.length<8){showToast('Password must be at least 8 characters.','error');return}
    await changePassword(account.id,password);
    showToast('Password changed successfully.');
    event.currentTarget.reset();
  });
}

function reportsPage() {
  const data=getStore();
  const invoices=role==='representative'?data.invoices.filter(i=>i.representativeId===account.id):data.invoices;
  const pending=invoices.filter(i=>i.status!== 'COMPLETED');
  const completed=invoices.filter(i=>i.status==='COMPLETED');
  const totals={};
  pending.forEach(invoice=>{const name=companyName(invoice.companyId);totals[name]=(totals[name]||0)+Number(invoice.billAmount)});
  return `<div class="card"><div class="card-header"><h2>Reports</h2><div><button id="exportReports" class="btn btn-secondary">Export CSV</button> <button id="printReports" class="btn btn-secondary">Print</button></div></div><div id="reportSection" class="card-body">
    ${statCards([
      {label:'Pending invoices',value:pending.length},
      {label:'Pending amount',value:formatCurrency(pending.reduce((sum,i)=>sum+Number(i.billAmount),0))},
      {label:'Completed invoices',value:completed.length},
      {label:'Completed amount',value:formatCurrency(completed.reduce((sum,i)=>sum+Number(i.billAmount),0))}
    ])}
    <h3>Pending amount by company</h3><div class="table-wrap"><table class="table"><thead><tr><th>Company</th><th>Pending amount</th></tr></thead><tbody>${Object.entries(totals).map(([name,amount])=>`<tr><td>${escapeHtml(name)}</td><td>${formatCurrency(amount)}</td></tr>`).join('')}</tbody></table></div>
  </div></div>`;
}

function bindReports() {
  document.querySelector('#exportReports')?.addEventListener('click',()=>{
    const data=getStore();
    const rows=data.invoices.filter(i=>role==='representative'?i.representativeId===account.id:true).map(i=>({Invoice:i.invoiceNumber,Company:companyName(i.companyId),Representative:representativeName(i.representativeId),Amount:i.billAmount,Status:STATUS_LABELS[i.status]}));
    exportCsv('pending-bills-report.csv',rows);
  });
  document.querySelector('#printReports')?.addEventListener('click',()=>printHtml('Pending Bill Report',document.querySelector('#reportSection').innerHTML));
}

function logsTable(limit) {
  const data=getStore();
  const logs=data.activityLogs.slice(0,limit);
  return `<div class="card"><div class="card-header"><h2>Recent Activity</h2></div><div class="card-body">${logs.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>User</th><th>Action</th></tr></thead><tbody>${logs.map(log=>`<tr><td>${formatDate(log.createdAt)}</td><td>${escapeHtml(accountName(log.userId))}</td><td>${escapeHtml(log.action)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-state">No recent activity.</div>'}</div></div>`;
}

function logsPage() {
  const data=getStore();
  return `<div class="card"><div class="card-header"><h2>Activity Logs</h2></div><div class="card-body"><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>${data.activityLogs.map(log=>`<tr><td>${formatDate(log.createdAt)}</td><td>${escapeHtml(accountName(log.userId))}</td><td>${escapeHtml(log.action)}</td><td>${escapeHtml(JSON.stringify(log.details||{}))}</td></tr>`).join('')}</tbody></table></div></div></div>`;
}

function backupPage() {
  return `<div class="card"><div class="card-header"><h2>Data Backup</h2></div><div class="card-body"><p>All application data is stored in the shared Firebase database. Export JSON to keep a copy, or restore a previously exported backup.</p><button id="exportBackup" class="btn btn-primary">Download JSON Backup</button> <input id="importBackup" type="file" accept="application/json" style="margin-top:12px"></div></div>`;
}

function bindBackup() {
  document.querySelector('#exportBackup')?.addEventListener('click',()=>exportJson('pending-bills-backup.json',getStore()));
  document.querySelector('#importBackup')?.addEventListener('change',async event=>{
    const file=event.target.files[0];
    if(!file)return;
    try{
      const restored=JSON.parse(await file.text());
      if(!Array.isArray(restored.accounts)||!Array.isArray(restored.companies)||!Array.isArray(restored.invoices)){throw new Error('Invalid backup file');}
      if(!confirm('Replace all shared database data with this backup?'))return;
      if(!await persist(restored))return;
      showToast('Backup restored. Please login again.');clearSession();location.replace('./login.html');
    }catch(error){showToast(error.message,'error')}
  });
}
})();
