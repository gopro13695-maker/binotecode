import { MotionTextGlyph } from './motion/ButtonIconMotion';
import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from './api';
import StaffOrders from './StaffOrders';
import './admin.css';


type CatalogImportDraft = {name:string;sku:string;priceRub:string;oldPriceRub:string;stock:number;categorySlug:string;brandSlug:string;description:string};
function parseDelimitedRows(source:string,delimiter:string):string[][]{
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(ch==='"'&&quoted&&source[i+1]==='"'){cell+='"';i++;continue;}
    if(ch==='"'){quoted=!quoted;continue;}
    if(ch===delimiter&&!quoted){row.push(cell.trim());cell='';continue;}
    if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(cell.trim());cell='';if(row.some(value=>value!==''))rows.push(row);row=[];continue;}
    cell+=ch;
  }
  row.push(cell.trim());if(row.some(value=>value!==''))rows.push(row);
  return rows;
}
function columnNumber(reference:string):number{
  const letters=(reference.match(/^[A-Z]+/i)?.[0]||'A').toUpperCase();let value=0;
  for(const char of letters)value=value*26+char.charCodeAt(0)-64;
  return value-1;
}
async function readXlsxEntry(buffer:ArrayBuffer,path:string):Promise<string|undefined>{
  const view=new DataView(buffer);let end=-1;
  for(let offset=buffer.byteLength-22;offset>=Math.max(0,buffer.byteLength-65557);offset--){if(view.getUint32(offset,true)===0x06054b50){end=offset;break;}}
  if(end<0)throw new Error('Файл Excel повреждён или не является XLSX.');
  const count=view.getUint16(end+10,true);let cursor=view.getUint32(end+16,true);
  for(let i=0;i<count;i++){
    if(view.getUint32(cursor,true)!==0x02014b50)throw new Error('Не удалось прочитать структуру XLSX.');
    const method=view.getUint16(cursor+10,true),compressedSize=view.getUint32(cursor+20,true);
    const nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true);
    const localOffset=view.getUint32(cursor+42,true);
    const name=new TextDecoder().decode(new Uint8Array(buffer,cursor+46,nameLength));
    if(name===path){
      if(view.getUint32(localOffset,true)!==0x04034b50)throw new Error('Повреждённая запись XLSX.');
      const localName=view.getUint16(localOffset+26,true),localExtra=view.getUint16(localOffset+28,true);
      const start=localOffset+30+localName+localExtra;
      const compressed=new Uint8Array(buffer,start,compressedSize);
      if(method===0)return new TextDecoder().decode(compressed);
      if(method!==8)throw new Error('Этот тип сжатия XLSX не поддерживается.');
      const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new TextDecoder().decode(await new Response(stream).arrayBuffer());
    }
    cursor+=46+nameLength+extraLength+commentLength;
  }
  return undefined;
}
async function parseXlsxGrid(file:File):Promise<string[][]>{
  const buffer=await file.arrayBuffer();
  const workbook=await readXlsxEntry(buffer,'xl/workbook.xml');
  const rels=await readXlsxEntry(buffer,'xl/_rels/workbook.xml.rels');
  if(!workbook||!rels)throw new Error('В Excel-файле не найдена книга или листы.');
  const parser=new DOMParser(),bookDoc=parser.parseFromString(workbook,'application/xml'),relsDoc=parser.parseFromString(rels,'application/xml');
  const sheet=bookDoc.getElementsByTagNameNS('*','sheet')[0];
  const relationId=sheet?.getAttribute('r:id');
  const relation=Array.from(relsDoc.getElementsByTagNameNS('*','Relationship')).find(item=>item.getAttribute('Id')===relationId);
  let target=relation?.getAttribute('Target')||'worksheets/sheet1.xml';
  target=target.replace(/^\/+/,'');
  let sheetPath=target.startsWith('xl/')?target:'xl/'+target;
  const parts:string[]=[];
  for(const part of sheetPath.split('/')){if(part==='..')parts.pop();else if(part!=='.')parts.push(part);}
  const sheetXml=await readXlsxEntry(buffer,parts.join('/'));
  if(!sheetXml)throw new Error('Не удалось прочитать первый лист Excel.');
  const sharedXml=await readXlsxEntry(buffer,'xl/sharedStrings.xml');
  const shared=sharedXml?Array.from(parser.parseFromString(sharedXml,'application/xml').getElementsByTagNameNS('*','si')).map(item=>Array.from(item.getElementsByTagNameNS('*','t')).map(node=>node.textContent||'').join('')):[];
  const doc=parser.parseFromString(sheetXml,'application/xml');
  return Array.from(doc.getElementsByTagNameNS('*','row')).map(row=>{
    const values:string[]=[];
    for(const cell of Array.from(row.getElementsByTagNameNS('*','c'))){
      const index=columnNumber(cell.getAttribute('r')||'A1'),type=cell.getAttribute('t');
      const value=type==='inlineStr'?Array.from(cell.getElementsByTagNameNS('*','t')).map(node=>node.textContent||'').join(''):cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';
      values[index]=type==='s'?(shared[Number(value)]||''):value;
    }
    return values.map(value=>value||'');
  });
}
function mapCatalogImportGrid(grid:string[][]):CatalogImportDraft[]{
  if(!grid.length)throw new Error('Файл не содержит строк.');
  const normalize=(value:string)=>value.toLowerCase().replace(/ё/g,'е').replace(/[\s_-]+/g,'').replace(/[₽.]/g,'');
  const headers=grid[0].map(normalize),find=(...names:string[])=>headers.findIndex(header=>names.includes(header));
  const columns={
    name:find('name','наименование','названиетовара','товар'),
    sku:find('sku','артикул','кодтовара','код'),
    price:find('pricerub','price','цена','ценаруб'),
    oldPrice:find('oldpricerub','стараяцена','ценабезскидки'),
    stock:find('stock','остаток','количество','количествонаскладе'),
    category:find('categoryslug','category','категория','категорияslug'),
    brand:find('brandslug','brand','бренд'),
    description:find('description','описание')
  };
  const missing=Object.entries({name:columns.name,sku:columns.sku,price:columns.price,stock:columns.stock,category:columns.category}).filter(([,index])=>index<0).map(([name])=>name);
  if(missing.length)throw new Error('Не найдены обязательные столбцы: '+missing.join(', ')+'. Скачайте шаблон импорта.');
  const result=grid.slice(1).filter(row=>row.some(value=>value.trim())).map(row=>{
    const value=(index:number)=>index<0?'':String(row[index]??'').trim();
    return {name:value(columns.name),sku:value(columns.sku),priceRub:value(columns.price).replace(/\s/g,'').replace(',','.'),oldPriceRub:value(columns.oldPrice).replace(/\s/g,'').replace(',','.'),stock:Number(value(columns.stock)),categorySlug:value(columns.category),brandSlug:value(columns.brand),description:value(columns.description)};
  });
  if(!result.length)throw new Error('В файле нет товаров для импорта.');
  if(result.length>100)throw new Error('За один импорт можно загрузить не более 100 товаров. Разделите файл на несколько частей.');
  const invalid=result.findIndex((row,index)=>row.name.length<2||!row.sku||!row.priceRub||!grid[index+1]?.[columns.stock]?.trim()||!Number.isInteger(row.stock)||row.stock<0||!row.categorySlug);
  if(invalid>=0)throw new Error('Проверьте обязательные поля в строке '+(invalid+2)+': название, SKU, цена, остаток и категория.');
  return result;
}

type Section = 'home' | 'products' | 'employees' | 'analytics' | 'buyers' | 'orders' | 'content' | 'settings' | 'keys' | 'profile';
type Employee = { id:number; name:string; email:string; role:string; active:boolean; last:string };
type Buyer = { id:number; name:string; email:string; orders:number; spent:string; last:string; segment:'Новый'|'Повторный' };
type Order = { id:number; customer:string; email:string; date:string; items:number; amount:string; payment:string; status:'Новый'|'В обработке'|'Завершён'|'Отменён' };
type ContentPage = { id:number; name:string; path:string; kind:string; updated:string; status:'Опубликована'|'Черновик' };

const navigation: {id:Section; label:string}[] = [
  {id:'home',label:'Главная'}, {id:'products',label:'Товары и склад'}, {id:'employees',label:'Сотрудники'}, {id:'analytics',label:'Аналитика'},
  {id:'buyers',label:'Покупатели'}, {id:'orders',label:'Заказы'}, {id:'content',label:'Контент'},
  {id:'settings',label:'Настройки'}
];

const initialEmployees:Employee[] = [
  {id:1,name:'Анна Смирнова',email:'anna@example.com',role:'Администратор',active:true,last:'Сегодня, 10:42'},
  {id:2,name:'Максим Петров',email:'maxim@example.com',role:'Менеджер',active:true,last:'Сегодня, 09:18'},
  {id:3,name:'Ирина Волкова',email:'irina@example.com',role:'Контент-менеджер',active:true,last:'Вчера, 16:07'},
  {id:4,name:'Дмитрий Орлов',email:'d.orlov@example.com',role:'Менеджер',active:true,last:'10 декабря, 18:31'}
];
const initialBuyers:Buyer[] = [
  {id:1,name:'Анна Смирнова',email:'anna.smirnova@example.com',orders:12,spent:'12 450 ₽',last:'10 декабря 2026',segment:'Повторный'},
  {id:2,name:'Максим Петров',email:'maxim.petrov@example.com',orders:8,spent:'8 200 ₽',last:'08 декабря 2026',segment:'Повторный'},
  {id:3,name:'Ирина Волкова',email:'irina.volkova@example.com',orders:3,spent:'2 990 ₽',last:'06 декабря 2026',segment:'Новый'},
  {id:4,name:'Дмитрий Орлов',email:'d.orlov@example.com',orders:5,spent:'5 400 ₽',last:'04 декабря 2026',segment:'Повторный'},
  {id:5,name:'Екатерина Белова',email:'ekaterina@example.com',orders:1,spent:'960 ₽',last:'11 декабря 2026',segment:'Новый'}
];
const initialOrders:Order[] = [
  {id:1048,customer:'Анна Смирнова',email:'anna@example.com',date:'11 дек 2026',items:3,amount:'12 450 ₽',payment:'Оплачено',status:'Новый'},
  {id:1047,customer:'Максим Петров',email:'maxim@example.com',date:'10 дек 2026',items:2,amount:'8 200 ₽',payment:'Оплачено',status:'В обработке'},
  {id:1046,customer:'Ирина Волкова',email:'irina@example.com',date:'10 дек 2026',items:1,amount:'2 990 ₽',payment:'Ожидает',status:'Новый'},
  {id:1045,customer:'Дмитрий Орлов',email:'d.orlov@example.com',date:'09 дек 2026',items:4,amount:'5 400 ₽',payment:'Оплачено',status:'Завершён'},
  {id:1044,customer:'Екатерина Белова',email:'ekaterina@example.com',date:'08 дек 2026',items:1,amount:'960 ₽',payment:'Возврат',status:'Отменён'}
];
const initialPages:ContentPage[] = [
  {id:1,name:'Главная',path:'/',kind:'Главная',updated:'—',status:'Опубликована'},
  {id:2,name:'О компании',path:'/about',kind:'Информационная',updated:'—',status:'Опубликована'},
  {id:3,name:'Доставка и оплата',path:'/delivery',kind:'Информационная',updated:'—',status:'Опубликована'},
  {id:4,name:'Контакты',path:'/contacts',kind:'Информационная',updated:'—',status:'Опубликована'},
  {id:5,name:'Политика конфиденциальности',path:'/privacy',kind:'Документ',updated:'—',status:'Черновик'}
];

function LineChart({color='green'}:{color?:'green'|'orange'}) {
  return <svg className={'admin-line-chart '+color} viewBox="0 0 640 150" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 128 C55 120 62 100 118 104 S180 78 232 84 S285 60 344 68 S396 48 454 56 S515 35 566 42 S611 17 640 13 L640 150 L0 150Z" className="chart-fill" />
    <path d="M0 128 C55 120 62 100 118 104 S180 78 232 84 S285 60 344 68 S396 48 454 56 S515 35 566 42 S611 17 640 13" className="chart-stroke" />
  </svg>;
}

function MiniBars() {
  const values=[42,66,54,82,70,91,76];
  return <div className="admin-bars">{values.map((v,i)=><div key={i} style={{height:v+'%'}} />)}</div>;
}

function Status({value}:{value:string}) {
  const cls=value==='Активен'||value==='Оплачено'||value==='Завершён'||value==='Опубликована'||value==='Повторный'?'success':
    value==='Новый'||value==='Истекает'||value==='Черновик'||value==='Ожидает'?'warning':
    value==='В обработке'?'info':'danger';
  return <span className={'admin-status '+cls}>{value}</span>;
}

export default function AdminPanel({onExit, previewMode = false, accessToken = null}:{onExit:()=>void; previewMode?:boolean; accessToken?:string|null}) {
  const [authorized,setAuthorized]=useState(previewMode);
  const [checkingAccess,setCheckingAccess]=useState(Boolean(accessToken && !previewMode));
  const [adminPermissions,setAdminPermissions]=useState<string[]>([]);
  const [adminName,setAdminName]=useState('');
  const catalogPermissions = ['products.create','products.update','inventory.view','inventory.receive'];
  const can = (permission: string) => adminPermissions.includes('*') || adminPermissions.includes(permission);
  const hasCatalogAccess = catalogPermissions.some(can);
  const hasOrderAccess = can('orders.view');
  const canManageCategoryAccess = can('categories.permissions.manage');
  const canViewRoles = can('roles.view');
  const canViewWarehouses = can('inventory.view');
  const [catalogRows,setCatalogRows]=useState<Array<Record<string,any>>>([]);
  const [catalogCategories,setCatalogCategories]=useState<Array<Record<string,any>>>([]);
  const [catalogBrands,setCatalogBrands]=useState<Array<Record<string,any>>>([]);
  const [warehouses,setWarehouses]=useState<Array<Record<string,any>>>([]);
  const [productName,setProductName]=useState('');
  const [productSku,setProductSku]=useState('');
  const [productPrice,setProductPrice]=useState('');
  const [productCategory,setProductCategory]=useState('');
  const [productBrand,setProductBrand]=useState('');
  const [productStock,setProductStock]=useState('0');
  const [brandName,setBrandName]=useState('');
  const [brandSlug,setBrandSlug]=useState('');
  const [variantProductId,setVariantProductId]=useState('');
  const [imageProductId,setImageProductId]=useState('');
  const [productImages,setProductImages]=useState<Array<Record<string,any>>>([]);
  const [variantName,setVariantName]=useState('');
  const [variantSku,setVariantSku]=useState('');
  const [variantPrice,setVariantPrice]=useState('');
  const [variantStock,setVariantStock]=useState('0');
  const [categoryName,setCategoryName]=useState('');
  const [categorySlug,setCategorySlug]=useState('');
  const [categoryDescription,setCategoryDescription]=useState('');
  const [selectedCategoryForRules,setSelectedCategoryForRules]=useState('');
  const [permissionOptions,setPermissionOptions]=useState<Array<Record<string,any>>>([]);
  const [roleOptions,setRoleOptions]=useState<Array<Record<string,any>>>([]);
  const [categoryRules,setCategoryRules]=useState<Array<{permission:string;roleId:string;effect:'allow'|'deny'}>>([]);
  const [rulePermission,setRulePermission]=useState('');
  const [ruleRole,setRuleRole]=useState('');
  const [ruleEffect,setRuleEffect]=useState<'allow'|'deny'>('allow');
  const [catalogBusy,setCatalogBusy]=useState(false);
  const [catalogMessage,setCatalogMessage]=useState('');
  const [importRows,setImportRows]=useState<CatalogImportDraft[]>([]);
  const [importFileName,setImportFileName]=useState('');
  const [keyError,setKeyError]=useState('');
  const [section,setSection]=useState<Section>('home');
  const [employees,setEmployees]=useState<Employee[]>(initialEmployees);
  const [buyers]=useState<Buyer[]>(initialBuyers);
  const [orders,setOrders]=useState<Order[]>(initialOrders);
  const [pages,setPages]=useState<ContentPage[]>(initialPages);
  const [search,setSearch]=useState('');
  const [roleFilter,setRoleFilter]=useState('Все');
  const [orderFilter,setOrderFilter]=useState('Все');
  const [buyerFilter,setBuyerFilter]=useState('Все');
  const [contentTab,setContentTab]=useState('Страницы');
  const [settingsTab,setSettingsTab]=useState('Основные');
  const [modal,setModal]=useState<'employee'|'key'|'content'|'order'|null>(null);
  const [staffManagement,setStaffManagement]=useState(false);
  const [formName,setFormName]=useState('');
  const [formEmail,setFormEmail]=useState('');
  const [formRole,setFormRole]=useState('Менеджер');
  const [formPage,setFormPage]=useState('');
  const [formPath,setFormPath]=useState('');
  const [generatedKey,setGeneratedKey]=useState('');
  const [selectedOrder,setSelectedOrder]=useState<Order|null>(null);
  const [saved,setSaved]=useState(false);
  const [range,setRange]=useState('30 дней');
  const [settings,setSettings]=useState({store:'Бинот',domain:'binote.ru',language:'Русский',currency:'RUB · ₽',phone:'',email:'',address:''});

  useEffect(()=>{
    if(previewMode)return;
    if(!accessToken){setAuthorized(false);setCheckingAccess(false);setKeyError('Войдите в аккаунт администратора.');return;}
    let active=true;
    setCheckingAccess(true);
    apiRequest<{permissions:string[];user:{fullName:string}}>('/auth/me').then(result=>{
      if(!active)return;
      const permissions = result.permissions || [];
      setAdminPermissions(permissions);
      setAdminName(result.user.fullName);
      const canCatalog = permissions.includes('*') || catalogPermissions.some(permission => permissions.includes(permission));
      const canOrders = permissions.includes('*') || permissions.includes('orders.view');
      setAuthorized(canCatalog || canOrders);
      if (canCatalog || canOrders) { setSection(canCatalog ? 'products' : 'orders'); setKeyError(''); }
      else setKeyError('У этой учётной записи нет прав на управление магазином.');
    }).catch(error=>{if(active){setAuthorized(false);setKeyError(error instanceof Error?error.message:'Не удалось проверить права доступа.');}}).finally(() => { if (active) setCheckingAccess(false); });
    return ()=>{active=false;};
  },[accessToken,previewMode]);

  useEffect(()=>{
    if(!authorized||previewMode||!hasCatalogAccess)return;
    let active=true;
    const none = Promise.resolve({ items: [] });
    Promise.all([
      apiRequest<{items:Array<Record<string,any>>}>('/catalog/categories'),
      apiRequest<{items:Array<Record<string,any>>}>('/catalog/brands'),
      apiRequest<{items:Array<Record<string,any>>}>('/products?limit=100&page=1'),
      canViewWarehouses ? apiRequest<{items:Array<Record<string,any>>}>('/admin/warehouses') : none,
      canViewRoles ? apiRequest<{items:Array<Record<string,any>>}>('/admin/permissions') : none,
      canViewRoles ? apiRequest<{items:Array<Record<string,any>>}>('/admin/roles') : none
    ]).then(([cats,brands,products,stockrooms,permissions,roles])=>{
      if(!active)return;
      setCatalogCategories(cats.items||[]);
      setCatalogBrands(brands.items||[]);
      setCatalogRows(products.items||[]);
      setWarehouses(stockrooms.items||[]);
      setPermissionOptions(permissions.items||[]);setRoleOptions(roles.items||[]);
      if(!productCategory&&cats.items?.[0]?.id)setProductCategory(String(cats.items[0].id));
      if(!selectedCategoryForRules&&cats.items?.[0]?.id)setSelectedCategoryForRules(String(cats.items[0].id));
    }).catch(error=>{if(active)setCatalogMessage(error instanceof Error?error.message:'Не удалось загрузить каталог и склад');});
    return ()=>{active=false;};
  },[authorized,previewMode,hasCatalogAccess,canViewRoles,canViewWarehouses]);

  useEffect(()=>{
    if(!authorized||previewMode||!imageProductId)return;
    void loadProductImages(imageProductId);
  },[authorized,previewMode,imageProductId]);
  useEffect(()=>{
    if(!authorized||previewMode||!selectedCategoryForRules||!canManageCategoryAccess)return;
    let active=true;
    apiRequest<{items:Array<Record<string,any>>}>('/admin/categories/'+encodeURIComponent(selectedCategoryForRules)+'/permissions')
      .then(result=>{if(active)setCategoryRules((result.items||[]).map(item=>({permission:String(item.permission),roleId:String(item.role_id),effect:item.effect==='deny'?'deny':'allow'})));})
      .catch(error=>{if(active)setCatalogMessage(error instanceof Error?error.message:'Не удалось загрузить права категории.');});
    return ()=>{active=false;};
  },[authorized,previewMode,selectedCategoryForRules,canManageCategoryAccess]);

  async function reloadAdminCatalog(){
    const [cats,brands,products,stockrooms]=await Promise.all([
      apiRequest<{items:Array<Record<string,any>>}>('/catalog/categories'),
      apiRequest<{items:Array<Record<string,any>>}>('/catalog/brands'),
      apiRequest<{items:Array<Record<string,any>>}>('/products?limit=100&page=1'),
      apiRequest<{items:Array<Record<string,any>>}>('/admin/warehouses')
    ]);
    setCatalogCategories(cats.items||[]);setCatalogBrands(brands.items||[]);setCatalogRows(products.items||[]);setWarehouses(stockrooms.items||[]);
  }
  async function loadProductImages(productId:string){
    if(!productId){setProductImages([]);return;}
    try{const result=await apiRequest<{items:Array<Record<string,any>>}>('/admin/products/'+encodeURIComponent(productId)+'/images');setProductImages(result.items||[]);}
    catch(error){setProductImages([]);setCatalogMessage(error instanceof Error?error.message:'Не удалось загрузить изображения товара.');}
  }
  async function uploadProductImage(file?:File){
    if(!file||!imageProductId||catalogBusy)return;
    if(file.size>10*1024*1024){setCatalogMessage('Изображение должно быть не больше 10 МБ.');return;}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)){setCatalogMessage('Поддерживаются JPEG, PNG и WebP.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{
      await apiRequest('/admin/products/'+encodeURIComponent(imageProductId)+'/images',{method:'POST',headers:{'Content-Type':file.type,'X-Image-Alt':file.name.replace(/\\.[^.]+$/,'').slice(0,240)},body:file});
      await loadProductImages(imageProductId);await reloadAdminCatalog();setCatalogMessage('Изображение загружено.');
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось загрузить изображение.');}
    finally{setCatalogBusy(false);}
  }
  async function deleteProductImage(imageId:string){
    if(!imageProductId||catalogBusy)return;
    setCatalogBusy(true);setCatalogMessage('');
    try{await apiRequest('/admin/products/'+encodeURIComponent(imageProductId)+'/images/'+encodeURIComponent(imageId),{method:'DELETE'});await loadProductImages(imageProductId);await reloadAdminCatalog();setCatalogMessage('Изображение удалено.');}
    catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось удалить изображение.');}
    finally{setCatalogBusy(false);}
  }
  async function handleCatalogImportFile(file?:File){
    if(!file)return;
    setCatalogMessage('');
    if(file.size>5*1024*1024){setCatalogMessage('Файл должен быть не больше 5 МБ.');return;}
    try{
      const extension=file.name.toLowerCase().split('.').pop();
      let grid:string[][];
      if(extension==='xlsx')grid=await parseXlsxGrid(file);
      else if(extension==='csv'||extension==='tsv'||extension==='txt'){
        const source=(await file.text()).replace(/^\uFEFF/,'');
        const firstLine=source.split(/\r?\n/,1)[0]||'';
        const candidates=[',',';','\t'];
        const delimiter=candidates.sort((a,b)=>firstLine.split(b).length-firstLine.split(a).length)[0];
        grid=parseDelimitedRows(source,delimiter);
      }else throw new Error('Поддерживаются файлы CSV, TSV и XLSX.');
      const rows=mapCatalogImportGrid(grid);
      setImportRows(rows);setImportFileName(file.name);
      setCatalogMessage('Файл проверен. Найдено товаров: '+rows.length+'. Проверьте предварительный просмотр и запустите импорт.');
    }catch(error){setImportRows([]);setImportFileName('');setCatalogMessage(error instanceof Error?error.message:'Не удалось прочитать файл.');}
  }
  async function importCatalogRows(){
    if(catalogBusy||!importRows.length)return;
    if(!warehouses[0]?.id){setCatalogMessage('Не найден активный склад.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{
      const result=await apiRequest<{imported:number;stocked:number}>('/admin/catalog/import',{method:'POST',body:JSON.stringify({warehouseId:String(warehouses[0].id),rows:importRows})});
      setCatalogMessage('Импорт завершён: '+result.imported+' товаров добавлено, '+result.stocked+' позиций приняты на склад. Существующие SKU не изменялись.');
      setImportRows([]);setImportFileName('');
      await reloadAdminCatalog();
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Импорт не выполнен. Данные не должны быть изменены.');}
    finally{setCatalogBusy(false);}
  }
  function downloadCatalogImportTemplate(){
    const content='\uFEFFname,sku,price_rub,old_price_rub,stock,category_slug,brand_slug,description\r\n';
    const blob=new Blob([content],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='binote-catalog-import-template.csv';link.click();URL.revokeObjectURL(url);
  }
  async function createCatalogProduct(){
    if(catalogBusy)return;
    const price=Number(productPrice.replace(',','.')),stock=Number(productStock);
    if(productName.trim().length<2||!/^[A-Za-z0-9._-]{2,64}$/.test(productSku.trim())||!Number.isFinite(price)||price<0||!productCategory||!Number.isInteger(stock)||stock<0){
      setCatalogMessage('Проверьте название, SKU, цену, категорию и начальный остаток.');return;
    }
    if(!warehouses[0]?.id){setCatalogMessage('Не найден активный склад.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{
      const slug=productSku.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      const created=await apiRequest<{id:string}>('/admin/products',{method:'POST',body:JSON.stringify({name:productName.trim(),sku:productSku.trim().toUpperCase(),slug,description:'',categoryId:productCategory,brandId:productBrand||null,priceKopecks:Math.round(price*100),status:'active'})});
      if(stock>0)await apiRequest('/admin/inventory/movements',{method:'POST',body:JSON.stringify({type:'receipt',productId:created.id,warehouseId:String(warehouses[0].id),quantity:stock,comment:'Первичная приёмка товара'})});
      setProductName('');setProductSku('');setProductPrice('');setProductStock('0');setCatalogMessage(stock>0?'Товар создан и поставлен на склад.':'Товар создан. Добавьте остаток перед продажей.');
      await reloadAdminCatalog();
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось создать товар.');}
    finally{setCatalogBusy(false);}
  }
  async function createProductVariant(){
    if(catalogBusy||!variantProductId)return;
    const price=Number(variantPrice.replace(',','.')),stock=Number(variantStock);
    if(!variantName.trim()||!/^[A-Za-z0-9._-]{2,64}$/.test(variantSku.trim())||!Number.isFinite(price)||price<0||!Number.isInteger(stock)||stock<0){
      setCatalogMessage('Проверьте название варианта, SKU, цену и остаток.');return;
    }
    if(!warehouses[0]?.id){setCatalogMessage('Не найден активный склад.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{
      const created=await apiRequest<{id:string}>('/admin/products/'+encodeURIComponent(variantProductId)+'/variants',{method:'POST',body:JSON.stringify({name:variantName.trim(),sku:variantSku.trim().toUpperCase(),priceKopecks:Math.round(price*100),status:'active'})});
      if(stock>0)await apiRequest('/admin/inventory/movements',{method:'POST',body:JSON.stringify({type:'receipt',variantId:created.id,warehouseId:String(warehouses[0].id),quantity:stock,comment:'Первичная приёмка варианта SKU'})});
      setVariantProductId('');setVariantName('');setVariantSku('');setVariantPrice('');setVariantStock('0');setCatalogMessage('Вариант SKU создан'+(stock>0?' и принят на склад.':'.'));
      await reloadAdminCatalog();
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось создать вариант SKU.');}
    finally{setCatalogBusy(false);}
  }
  async function createCatalogCategory(){
    if(catalogBusy)return;
    const name=categoryName.trim(),slug=categorySlug.trim().toLowerCase();
    if(name.length<2||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){setCatalogMessage('Укажите название категории и slug латиницей.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{
      const created=await apiRequest<{id:string}>('/admin/categories',{method:'POST',body:JSON.stringify({name,slug,description:categoryDescription.trim(),sortOrder:catalogCategories.length*10})});
      setCategoryName('');setCategorySlug('');setCategoryDescription('');
      await reloadAdminCatalog();setSelectedCategoryForRules(created.id);setProductCategory(created.id);
      setCatalogMessage('Категория создана. Теперь настройте права доступа.');
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось создать категорию.');}
    finally{setCatalogBusy(false);}
  }
  async function saveCategoryPermissions(){
    if(catalogBusy||!selectedCategoryForRules)return;
    setCatalogBusy(true);setCatalogMessage('');
    try{
      await apiRequest('/admin/categories/'+encodeURIComponent(selectedCategoryForRules)+'/permissions',{method:'PUT',body:JSON.stringify({rules:categoryRules})});
      setCatalogMessage('Права категории сохранены.');
    }catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось сохранить права категории.');}
    finally{setCatalogBusy(false);}
  }
  function addCategoryRule(){
    if(!rulePermission||!ruleRole)return;
    if(categoryRules.some(rule=>rule.permission===rulePermission&&rule.roleId===ruleRole)){setCatalogMessage('Такое правило уже добавлено.');return;}
    setCategoryRules(old=>[...old,{permission:rulePermission,roleId:ruleRole,effect:ruleEffect}]);
  }
  async function createCatalogBrand(){
    if(catalogBusy)return;
    const name=brandName.trim(),slug=brandSlug.trim().toLowerCase();
    if(name.length<2||! /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){setCatalogMessage('Укажите название бренда и латинский slug.');return;}
    setCatalogBusy(true);setCatalogMessage('');
    try{await apiRequest('/admin/brands',{method:'POST',body:JSON.stringify({name,slug})});setBrandName('');setBrandSlug('');setCatalogMessage('Бренд добавлен.');await reloadAdminCatalog();}
    catch(error){setCatalogMessage(error instanceof Error?error.message:'Не удалось создать бренд.');}
    finally{setCatalogBusy(false);}
  }

  const filteredEmployees=useMemo(()=>employees.filter(e=>
    (e.name+' '+e.email).toLowerCase().includes(search.toLowerCase()) &&
    (roleFilter==='Все'||e.role===roleFilter)),[employees,search,roleFilter]);
  const filteredBuyers=useMemo(()=>buyers.filter(b=>
    (b.name+' '+b.email).toLowerCase().includes(search.toLowerCase()) &&
    (buyerFilter==='Все'||b.segment===buyerFilter)),[buyers,search,buyerFilter]);
  const filteredOrders=useMemo(()=>orders.filter(o=>
    (String(o.id)+' '+o.customer+' '+o.email).toLowerCase().includes(search.toLowerCase()) &&
    (orderFilter==='Все'||(orderFilter==='Новые'&&o.status==='Новый')||(orderFilter==='В обработке'&&o.status==='В обработке')||(orderFilter==='Завершённые'&&o.status==='Завершён'))),[orders,search,orderFilter]);

  function openModal(kind:'employee'|'key'|'content'|'order') {
    setModal(kind); setFormName(''); setFormEmail(''); setFormRole('Менеджер'); setFormPage(''); setFormPath('');
  }

  if (checkingAccess && !previewMode) return <main className="admin-gate"><h1 role="status">Проверяем права доступа…</h1></main>;

  if(!authorized) {
    return <div className="admin-gate">
      <div className="admin-gate-card">
        <h1>{accessToken?'Недостаточно прав':'Вход в админ-панель'}</h1>
        <p>Панель доступна только аккаунтам с назначенными административными разрешениями.</p>
        {keyError&&<span className="admin-error">{keyError}</span>}
        <button className="admin-light-button" onClick={onExit}>{accessToken?'Вернуться на сайт':'Войти в аккаунт'}</button>
        <small>Доступ назначает суперадминистратор магазина.</small>
      </div>
      <button className="admin-back" onClick={onExit}>Вернуться к сайту</button>
    </div>;
  }

  return <div className="admin-app">
    {previewMode && <div className="admin-preview-banner">ПРЕДПРОСМОТР · демонстрационные данные · авторизация и изменения пока не подключены к серверу</div>}
    <header className="admin-header">
      <button className="admin-brand" onClick={() => setSection(previewMode ? 'home' : hasCatalogAccess ? 'products' : 'orders')}>бинот админ-панель</button>
      <div className="admin-header-actions">
        {previewMode ? <><button className="admin-top-pill" onClick={()=>setSection('profile')}>Главный администратор</button><button className="admin-top-icon" aria-label="Ключи доступа" onClick={()=>setSection('keys')}><MotionTextGlyph name="staff-keys">⚿</MotionTextGlyph></button></> : <span className="staff-name">{adminName}</span>}
        <button className="admin-top-icon" aria-label="На сайт" onClick={onExit}><MotionTextGlyph name="staff-site">☻</MotionTextGlyph></button>
      </div>
    </header>
    <aside className="admin-sidebar" aria-label="Разделы управления" tabIndex={0}>
      {navigation.filter(item => previewMode || (item.id === 'products' && hasCatalogAccess) || (item.id === 'orders' && hasOrderAccess)).map(item=><button key={item.id} className={section===item.id?'selected':''} onClick={()=>{setSection(item.id);setSearch('');setStaffManagement(false);}}>{item.label}</button>)}
    </aside>
    <main className="admin-content">
      {section==='products'&&(previewMode||hasCatalogAccess)&&<section className="admin-catalog-section">
        <div className="admin-heading"><div><h1>Товары и склад</h1><p>Публикация товаров, SKU и начальная приёмка на московский склад</p></div></div>
        {previewMode?<p className="admin-preview-banner">В предпросмотре управление каталогом отключено.</p>:<>
          {catalogMessage&&<p className="admin-catalog-message">{catalogMessage}</p>}
          <div className="admin-catalog-grid admin-category-admin-grid">
            <form className="admin-catalog-card" onSubmit={event=>{event.preventDefault();void createCatalogCategory();}}>
              <h2>Создать категорию</h2>
              <label>Название<input value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="Например, Разъёмы питания"/></label>
              <label>Slug латиницей<input value={categorySlug} onChange={e=>setCategorySlug(e.target.value)} placeholder="razemy-pitaniya"/></label>
              <label>Описание<input value={categoryDescription} onChange={e=>setCategoryDescription(e.target.value)} placeholder="Описание категории"/></label>
              <button className="admin-outline-button" type="submit" disabled={catalogBusy}>Создать категорию</button>
              <small>Новая категория сразу появится в публичном каталоге после публикации первого товара.</small>
            </form>
            {canManageCategoryAccess?<div className="admin-catalog-card">
              <h2>Права доступа категории</h2>
              <label>Категория<select value={selectedCategoryForRules} onChange={e=>setSelectedCategoryForRules(e.target.value)}>{catalogCategories.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}</select></label>
              <div className="admin-category-rule-editor">
                <label>Разрешение<select value={rulePermission} onChange={e=>setRulePermission(e.target.value)}><option value="">Выберите право</option>{permissionOptions.map(item=><option key={String(item.code)} value={String(item.code)}>{String(item.code)} — {String(item.description)}</option>)}</select></label>
                <label>Роль<select value={ruleRole} onChange={e=>setRuleRole(e.target.value)}><option value="">Выберите роль</option>{roleOptions.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}</select></label>
                <label>Действие<select value={ruleEffect} onChange={e=>setRuleEffect(e.target.value as 'allow'|'deny')}><option value="allow">Разрешить</option><option value="deny">Запретить</option></select></label>
                <button className="admin-outline-button" type="button" onClick={addCategoryRule}>Добавить правило</button>
              </div>
              <div className="admin-category-rule-list">{categoryRules.map((rule,index)=><div key={rule.permission+'-'+rule.roleId}><span>{roleOptions.find(role=>String(role.id)===rule.roleId)?.name||rule.roleId}</span><b>{rule.permission}</b><Status value={rule.effect==='allow'?'Разрешено':'Запрещено'}/><button type="button" onClick={()=>setCategoryRules(old=>old.filter((_,i)=>i!==index))}>Убрать</button></div>)}</div>
              <button className="admin-light-button" disabled={catalogBusy||!selectedCategoryForRules} onClick={()=>void saveCategoryPermissions()}>Сохранить права категории</button>
              <small>Правила применяются сервером при создании и изменении товаров. Запрет имеет приоритет над разрешением.</small>
            </div>:<div className="admin-catalog-card"><h2>Права доступа категории</h2><p>Настройка правил доступна суперадминистратору.</p></div>}
          </div>
          <div className="admin-catalog-card admin-import-card">
            <div className="admin-import-heading"><div><h2>Массовый импорт товаров</h2><p>Загрузите Excel (.xlsx) или CSV из вашей товарной учётной системы.</p></div><button className="admin-outline-button" type="button" onClick={downloadCatalogImportTemplate}>Скачать шаблон CSV</button></div>
            <label className="admin-import-file">Файл каталога<input type="file" accept=".xlsx,.csv,.tsv,.txt" disabled={catalogBusy} onChange={event=>{void handleCatalogImportFile(event.target.files?.[0]);event.currentTarget.value='';}}/></label>
            {importFileName&&<p className="admin-import-file-name">{importFileName} · {importRows.length} строк</p>}
            {importRows.length>0&&<>
              <div className="admin-import-preview"><b>Предварительный просмотр</b><div className="admin-import-table"><div className="admin-import-row admin-import-head"><span>Товар</span><span>SKU</span><span>Цена</span><span>Остаток</span><span>Категория</span></div>{importRows.slice(0,8).map((row,index)=><div className="admin-import-row" key={row.sku+'-'+index}><span>{row.name}</span><span>{row.sku}</span><span>{row.priceRub} ₽</span><span>{row.stock}</span><span>{row.categorySlug}</span></div>)}</div>{importRows.length>8&&<small>И ещё {importRows.length-8} строк.</small>}</div>
              <button className="admin-light-button" type="button" disabled={catalogBusy} onClick={()=>void importCatalogRows()}>{catalogBusy?'Импортируем…':'Импортировать '+importRows.length+' товаров на склад'}</button>
              <button className="admin-import-cancel" type="button" disabled={catalogBusy} onClick={()=>{setImportRows([]);setImportFileName('');}}>Отменить загрузку</button>
            </>}
            <small>Обязательные столбцы: name, sku, price_rub, stock, category_slug. Цена в рублях. Бренд указывается по slug или точному названию. Повторные SKU не перезаписываются. Импорт одной загрузки выполняется целиком или не выполняется совсем.</small>
          </div>
          <div className="admin-catalog-grid">
            <form className="admin-catalog-card" onSubmit={event=>{event.preventDefault();void createCatalogProduct();}}>
              <h2>Новый товар</h2>
              <label>Название товара<input value={productName} onChange={e=>setProductName(e.target.value)} required minLength={2} placeholder="Например, аккумулятор для ноутбука"/></label>
              <label>Артикул / SKU<input value={productSku} onChange={e=>setProductSku(e.target.value.toUpperCase())} required placeholder="BT-AC-052"/></label>
              <label>Цена, ₽<input inputMode="decimal" value={productPrice} onChange={e=>setProductPrice(e.target.value)} required placeholder="5490"/></label>
              <label>Категория<select value={productCategory} onChange={e=>setProductCategory(e.target.value)} required><option value="">Выберите категорию</option>{catalogCategories.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}</select></label>
              <label>Бренд<select value={productBrand} onChange={e=>setProductBrand(e.target.value)}><option value="">Без бренда</option>{catalogBrands.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}</select></label>
              <label>Начальный остаток, шт.<input type="number" min="0" step="1" value={productStock} onChange={e=>setProductStock(e.target.value)}/></label>
              <button className="admin-light-button" type="submit" disabled={catalogBusy}>{catalogBusy?'Сохраняем…':'Создать товар и принять на склад'}</button>
              <small>Цена хранится в копейках. Начальный остаток записывается отдельным движением склада.</small>
            </form>
            <div className="admin-catalog-card">
              <h2>Добавить бренд</h2>
              <label>Название бренда<input value={brandName} onChange={e=>setBrandName(e.target.value)} placeholder="Acer"/></label>
              <label>Slug латиницей<input value={brandSlug} onChange={e=>setBrandSlug(e.target.value)} placeholder="acer"/></label>
              <button className="admin-outline-button" disabled={catalogBusy} onClick={()=>void createCatalogBrand()}>Добавить бренд</button>
              <h3>Активные бренды</h3>
              <div className="admin-catalog-tags">{catalogBrands.map(item=><span key={String(item.id)}>{String(item.name)}</span>)}</div>
            </div>
          </div>
          <div className="admin-catalog-card admin-catalog-list">
            <h2>Опубликованные товары</h2>
            <label>Товар для добавления варианта<select value={variantProductId} onChange={e=>setVariantProductId(e.target.value)}><option value="">Выберите товар</option>{catalogRows.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)} · {String(item.sku)}</option>)}</select></label>
            {variantProductId&&<div className="admin-variant-form">
              <label>Название варианта<input value={variantName} onChange={e=>setVariantName(e.target.value)} placeholder="Например, 4-cell 4400 mAh"/></label>
              <label>SKU варианта<input value={variantSku} onChange={e=>setVariantSku(e.target.value.toUpperCase())} placeholder="BT-AC-052-4C"/></label>
              <label>Цена, ₽<input inputMode="decimal" value={variantPrice} onChange={e=>setVariantPrice(e.target.value)} placeholder="5990"/></label>
              <label>Начальный остаток, шт.<input type="number" min="0" step="1" value={variantStock} onChange={e=>setVariantStock(e.target.value)}/></label>
              <button className="admin-outline-button" disabled={catalogBusy} onClick={()=>void createProductVariant()}>{catalogBusy?'Сохраняем…':'Создать вариант и принять на склад'}</button>
            </div>}
            <div className="admin-image-manager">
              <h3>Фотографии товаров</h3>
              <label>Выберите товар<select value={imageProductId} onChange={event=>setImageProductId(event.target.value)}><option value="">Выберите товар для управления фото</option>{catalogRows.map(item=><option key={String(item.id)} value={String(item.id)}>{String(item.name)} · {String(item.sku)}</option>)}</select></label>
              {imageProductId&&<>
                <label className="admin-image-upload">Добавить изображения<input type="file" accept="image/jpeg,image/png,image/webp" disabled={catalogBusy} onChange={event=>{const file=event.target.files?.[0];void uploadProductImage(file);event.currentTarget.value='';}}/><small>JPEG, PNG или WebP · до 10 МБ. Первое изображение автоматически становится главным.</small></label>
                <div className="admin-image-grid">{productImages.map(image=><div className="admin-image-item" key={String(image.id)}>
                  <img src={String(image.url)} alt={String(image.alt||'Фото товара')}/>
                  <div><span>{image.is_primary?'Главное фото':'Дополнительное фото'}</span><button type="button" className="admin-image-delete" disabled={catalogBusy} onClick={()=>void deleteProductImage(String(image.id))}>Удалить</button></div>
                </div>)}{productImages.length===0&&<p className="admin-empty">У товара пока нет фотографий.</p>}</div>
              </>}
            </div>
            <div className="admin-catalog-table">
              <div className="admin-catalog-row admin-catalog-head"><span>Товар</span><span>SKU</span><span>Категория</span><span>Цена</span><span>Остаток</span></div>
              {catalogRows.map(item=><div className="admin-catalog-row" key={String(item.id)}><span><b>{String(item.name)}</b><small>{String(item.brand_name||'Без бренда')}</small></span><span>{String(item.sku)}</span><span>{String(item.category_name||'—')}</span><span>{(Number(item.price_kopecks||0)/100).toLocaleString('ru-RU')} ₽</span><span>{Number(item.available_quantity||0)} шт.</span></div>)}
              {catalogRows.length===0&&<p className="admin-empty">Пока нет опубликованных товаров.</p>}
            </div>
            <small>Склад: {warehouses.map(item=>String(item.name)).join(', ')||'не настроен'}. Остатки обновляются через журнал складских движений.</small>
          </div>
        </>}
      </section>}
      {!previewMode && hasOrderAccess && section === 'orders' && <StaffOrders canUpdate={can('orders.update_status')} />}
      {previewMode&&section==='home'&&<section>
        <div className="admin-heading"><div><h1>Главная</h1><p>Обзор работы магазина</p></div></div>
        <div className="admin-dashboard-grid">
          <article className="admin-dashboard-card green-card"><b>Выручка за месяц</b><LineChart/><strong>393 830 ₽</strong><small>+7%</small></article>
          <article className="admin-dashboard-card orange-card"><b>Заказов за месяц</b><LineChart color="orange"/><strong>41 шт</strong><small>+1%</small></article>
          <article className="admin-dashboard-card green-card"><b>Покупателей за месяц</b><LineChart/><strong>39 чел</strong><small>+5%</small></article>
          <article className="admin-dashboard-card green-card"><b>Сотрудников за месяц</b><LineChart/><strong>{employees.length} чел</strong><small>+15%</small></article>
          <article className="admin-note-card"><strong>Не хватает функционала — напишите на почту</strong><small>example@mail.com</small></article>
        </div>
      </section>}

      {previewMode&&section==='employees'&&<section>
        <div className="admin-heading"><div><h1>Сотрудники</h1><p>Управление сотрудниками и правами доступа</p></div><button className="admin-light-button" onClick={()=>setStaffManagement(!staffManagement)}>{staffManagement?'К списку сотрудников':'Управление сотрудниками'}</button></div>
        {staffManagement&&<div className="admin-toolbar"><p>Управление доступами и приглашениями</p><button className="admin-light-button" onClick={()=>openModal('employee')}>Добавить сотрудника</button></div>}
        <div className="admin-toolbar">
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по имени или электронной почте"/>
          <div className="admin-filters">{['Все','Администратор','Менеджер','Контент-менеджер'].map(f=><button className={roleFilter===f?'active':''} key={f} onClick={()=>setRoleFilter(f)}>{f}</button>)}</div>
          <small>{filteredEmployees.length} сотрудника</small>
        </div>
        <div className="admin-table" role="region" aria-label="Таблица, прокручивается по горизонтали" tabIndex={0}>
          <div className="admin-table-head employee-cols"><span>Сотрудник</span><span>Роль</span><span>Статус</span><span>Последняя активность</span><span /></div>
          {filteredEmployees.map(e=><div className="admin-table-row employee-cols" key={e.id}>
            <div className="admin-primary-cell"><b>{e.name}</b><small>{e.email}</small></div><span>{e.role}</span><Status value={e.active?'Активен':'Отключён'}/><small>{e.last}</small>
            <button className="admin-more" aria-label={`Редактировать сотрудника: ${e.name}`} onClick={()=>{setFormName(e.name);setFormEmail(e.email);setFormRole(e.role);setModal('employee');}}><MotionTextGlyph name="staff-more">•••</MotionTextGlyph></button>
          </div>)}
        </div>
        {staffManagement&&<p className="admin-footnote">Приглашения и роли станут активны после подключения сервера авторизации.</p>}
      </section>}

      {previewMode&&section==='analytics'&&<section>
        <div className="admin-heading"><div><h1>Аналитика</h1><p>Показатели продаж и активности магазина</p></div><button className="admin-outline-button" onClick={()=>setSaved(true)}>Экспорт отчёта</button></div>
        <div className="admin-toolbar"><div className="admin-filters">{['7 дней','30 дней','90 дней'].map(f=><button className={range===f?'active':''} key={f} onClick={()=>setRange(f)}>{f}</button>)}</div><span className="admin-muted">Период: 12 ноя — 11 дек</span></div>
        <div className="admin-kpis"><div><small>Выручка</small><b>39 383 ₽</b><em>+7% за период</em></div><div><small>Заказы</small><b>41</b><em>+1% за период</em></div><div><small>Покупатели</small><b>39</b><em>+5% за период</em></div><div><small>Средний чек</small><b>961 ₽</b><em className="muted-em">За выбранный период</em></div></div>
        <div className="admin-chart-panel"><div className="admin-panel-title"><b>Динамика выручки</b><span>39 383 ₽ · +7% к прошлому периоду</span></div><LineChart/><div className="admin-chart-dates"><span>12 ноя</span><span>18 ноя</span><span>24 ноя</span><span>30 ноя</span><span>06 дек</span><span>11 дек</span></div></div>
        <div className="admin-chart-row"><div className="admin-chart-panel"><div className="admin-panel-title"><b>Динамика заказов</b><span>41 заказ</span></div><MiniBars/></div><div className="admin-chart-panel"><div className="admin-panel-title"><b>Новые покупатели</b><span>39 покупателей</span></div><LineChart/></div></div>
        {saved&&<p className="admin-footnote">Отчёт будет доступен для скачивания после подключения аналитического API.</p>}
      </section>}

      {previewMode&&section==='buyers'&&<section>
        <div className="admin-heading"><div><h1>Покупатели</h1><p>База клиентов и история покупок</p></div><button className="admin-outline-button" onClick={()=>setSaved(true)}>Экспорт покупателей</button></div>
        <div className="admin-toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Поиск по имени, почте или телефону"/><div className="admin-filters">{['Все','Новый','Повторный'].map(f=><button className={buyerFilter===f?'active':''} key={f} onClick={()=>setBuyerFilter(f)}>{f}</button>)}</div><small>39 покупателей</small></div>
        <div className="admin-table" role="region" aria-label="Таблица, прокручивается по горизонтали" tabIndex={0}>
          <div className="admin-table-head buyer-cols"><span>Покупатель</span><span>Заказы</span><span>Всего потрачено</span><span>Последний заказ</span><span>Сегмент</span><span>Действия</span></div>
          {filteredBuyers.map(b=><div className="admin-table-row buyer-cols" key={b.id}>
            <div className="admin-primary-cell"><b>{b.name}</b><small>{b.email}</small></div><b>{b.orders}</b><b>{b.spent}</b><small>{b.last}</small><Status value={b.segment}/><button className="admin-outline-button tiny" onClick={()=>setSaved(true)}>Открыть карточку</button>
          </div>)}
        </div>
        <p className="admin-footnote">Показано {filteredBuyers.length} записей из 39 покупателей</p>
      </section>}

      {previewMode&&section==='orders'&&<section>
        <div className="admin-heading"><div><h1>Заказы</h1><p>Управление заказами и их обработкой</p></div><button className="admin-outline-button" onClick={()=>setSaved(true)}>Экспорт заказов</button></div>
        <div className="admin-toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Номер заказа или покупатель"/><div className="admin-filters">{['Все','Новые','В обработке','Завершённые'].map(f=><button className={orderFilter===f?'active':''} key={f} onClick={()=>setOrderFilter(f)}>{f}</button>)}</div><small>41 заказ</small></div>
        <div className="admin-table" role="region" aria-label="Таблица, прокручивается по горизонтали" tabIndex={0}>
          <div className="admin-table-head order-cols"><span>Заказ</span><span>Дата</span><span>Покупатель</span><span>Сумма</span><span>Оплата</span><span>Статус</span><span>Действия</span></div>
          {filteredOrders.map(o=><div className="admin-table-row order-cols" key={o.id}>
            <div className="admin-primary-cell"><b>#{o.id}</b><small>{o.items} товара</small></div><small>{o.date}</small><div className="admin-primary-cell"><b>{o.customer}</b><small>{o.email}</small></div><b>{o.amount}</b><Status value={o.payment}/><Status value={o.status}/><button className="admin-outline-button tiny" onClick={()=>{setSelectedOrder(o);setModal('order');}}>Открыть</button>
          </div>)}
        </div>
        <p className="admin-footnote">Показано {filteredOrders.length} заказов из 41</p>
      </section>}

      {previewMode&&section==='content'&&<section>
        <div className="admin-heading"><div><h1>Контент</h1><p>Управление страницами и материалами сайта</p></div><button className="admin-outline-button" onClick={()=>openModal('content')}>Создать страницу</button></div>
        <div className="admin-filters content-tabs">{['Страницы','Баннеры','Блоки главной','SEO'].map(tab=><button key={tab} className={contentTab===tab?'active':''} onClick={()=>setContentTab(tab)}>{tab}</button>)}</div>
        {contentTab==='Страницы'?<div className="admin-table" role="region" aria-label="Таблица, прокручивается по горизонтали" tabIndex={0}>
          <div className="admin-table-head content-cols"><span>Страница</span><span>Адрес</span><span>Тип</span><span>Обновлено</span><span>Статус</span><span>Действия</span></div>
          {pages.map(p=><div className="admin-table-row content-cols" key={p.id}><div className="admin-primary-cell"><b>{p.name}</b><small>{p.kind==='Главная'?'Основная страница сайта':'Страница сайта'}</small></div><span>{p.path}</span><span>{p.kind}</span><small>{p.updated}</small><Status value={p.status}/><button className="admin-outline-button tiny" onClick={()=>{setFormPage(p.name);setFormPath(p.path);setModal('content');}}>Редактировать</button></div>)}
        </div>:<div className="admin-empty-panel"><h3>{contentTab}</h3><p>Здесь будут отображаться {contentTab.toLowerCase()} сайта.</p><button className="admin-light-button" onClick={()=>setSaved(true)}>Добавить материал</button></div>}
        <p className="admin-footnote">Содержимое можно редактировать отдельно для каждой страницы.</p>
      </section>}

      {previewMode&&section==='settings'&&<section>
        <div className="admin-heading"><div><h1>Настройки</h1><p>Параметры магазина и административной панели</p></div><button className="admin-light-button" onClick={()=>setSaved(true)}>Сохранить изменения</button></div>
        <div className="admin-filters settings-tabs">{['Основные','Контакты','Заказы','Уведомления','Безопасность'].map(t=><button key={t} className={settingsTab===t?'active':''} onClick={()=>setSettingsTab(t)}>{t}</button>)}</div>
        <div className="admin-settings-grid">
          <div className="admin-settings-card"><h3>{settingsTab==='Основные'?'Основные данные':settingsTab}</h3><p>Изменения вступят в силу после сохранения.</p>
            {settingsTab==='Основные'&&<div className="admin-form-grid">
              <label>Название магазина<input value={settings.store} onChange={e=>setSettings({...settings,store:e.target.value})}/></label>
              <label>Адрес сайта<input value={settings.domain} onChange={e=>setSettings({...settings,domain:e.target.value})}/></label>
              <label>Язык интерфейса<select value={settings.language} onChange={e=>setSettings({...settings,language:e.target.value})}><option>Русский</option><option>English</option></select></label>
              <label>Валюта магазина<select value={settings.currency} onChange={e=>setSettings({...settings,currency:e.target.value})}><option>RUB · ₽</option><option>EUR · €</option></select></label>
            </div>}
            {settingsTab==='Контакты'&&<div className="admin-form-grid">
              <label>Телефон<input value={settings.phone} onChange={e=>setSettings({...settings,phone:e.target.value})} placeholder="Не указан"/></label>
              <label>Электронная почта<input value={settings.email} onChange={e=>setSettings({...settings,email:e.target.value})} placeholder="Не указана"/></label>
              <label className="span-two">Адрес<input value={settings.address} onChange={e=>setSettings({...settings,address:e.target.value})} placeholder="Не указан"/></label>
            </div>}
            {settingsTab==='Заказы'&&<div className="admin-setting-switch"><span>Автоматически подтверждать заказы</span><input type="checkbox" defaultChecked/></div>}
            {settingsTab==='Уведомления'&&<div className="admin-setting-switch"><span>Отправлять уведомления о новых заказах</span><input type="checkbox" defaultChecked/></div>}
            {settingsTab==='Безопасность'&&<div className="admin-setting-switch"><span>Подтверждать вход по ключу доступа</span><input type="checkbox" defaultChecked/></div>}
          </div>
          <div className="admin-settings-card"><h3>{settingsTab==='Основные'?'Контакты магазина':'Справка'}</h3><p>Данные для отображения покупателям</p><div className="admin-setting-info"><b>Телефон</b><span>{settings.phone||'Не указан'}</span><b>Электронная почта</b><span>{settings.email||'Не указана'}</span><b>Адрес</b><span>{settings.address||'Не указан'}</span></div></div>
        </div>
        {saved&&<p className="admin-footnote">Настройки сохранены в демонстрационном состоянии интерфейса.</p>}
      </section>}

      {previewMode&&section==='keys'&&<section>
        <div className="admin-heading"><div><h1>Ключи доступа</h1><p>Выпущенные ключи для входа в административную панель</p></div><button className="admin-light-button" onClick={()=>openModal('key')}>Создать ключ</button></div>
        <div className="admin-key-generator"><div><b>Параметры нового ключа</b><small>Полный ключ показывается только один раз после генерации.</small></div><div className="admin-generator-fields"><label>Роль<select value={formRole} onChange={e=>setFormRole(e.target.value)}><option>Менеджер</option><option>Администратор</option><option>Контент-менеджер</option></select></label><label>Срок действия<select><option>Выбрать срок</option><option>7 дней</option><option>30 дней</option><option>Бессрочно</option></select></label><label>Лимит активаций<select><option>1 использование</option><option>5 использований</option></select></label><button className="admin-light-button" onClick={()=>{const key='BN-'+Math.random().toString(36).slice(2,6).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();setGeneratedKey(key);setModal('key');}}>Сгенерировать ключ</button></div></div>
        <div className="admin-table" role="region" aria-label="Таблица, прокручивается по горизонтали" tabIndex={0}>
          <div className="admin-table-head key-cols"><span>Ключ</span><span>Роль</span><span>Создан</span><span>Истекает</span><span>Активации</span><span>Статус</span><span>Действия</span></div>
          {['••••••••8F2A','••••••••31BD','••••••••A92C','••••••••F4C1'].map((k,i)=><div className="admin-table-row key-cols" key={k}><b>{k}</b><span>{i===1?'Контент-менеджер':'Менеджер'}</span><small>11 дек 2026</small><small>{i===0?'Бессрочно':'20 дек 2026'}</small><span>{i===1?'1 / 1':'0 / 1'}</span><Status value={['Активен','Использован','Истекает','Истёк'][i]}/><button className="admin-danger-button tiny" onClick={e=>{(e.currentTarget as HTMLButtonElement).textContent='Отозван';}}>Отозвать</button></div>)}
        </div>
      </section>}

      {previewMode&&section==='profile'&&<section>
        <div className="admin-heading"><div><h1>Аккаунт</h1><p>Личные данные и безопасность профиля</p></div></div>
        <div className="admin-settings-grid profile-grid">
          <div className="admin-settings-card"><h3>Профиль администратора</h3><div className="admin-profile-fields"><label>Имя<input defaultValue="Главный администратор"/></label><label>Электронная почта<input placeholder="Не указана"/></label><label>Роль<input readOnly value="Главный администратор"/></label></div><p>Эти данные используются для идентификации администратора.</p><button className="admin-light-button" onClick={()=>setSaved(true)}>Сохранить изменения</button></div>
          <div className="admin-settings-card"><h3>Безопасность</h3><b>Пароль</b><p>Регулярно обновляйте пароль для защиты аккаунта.</p><button className="admin-outline-button" onClick={()=>setSaved(true)}>Изменить пароль</button><h3>Активные сеансы</h3><p>Текущий сеанс · Вы используете эту сессию.</p><button className="admin-danger-button" onClick={()=>{setAuthorized(false);onExit();}}>Выйти из аккаунта</button></div>
        </div>
      </section>}
    </main>

    {previewMode&&modal&&<div className="admin-modal-backdrop" onClick={()=>setModal(null)}><div className="admin-modal" onClick={e=>e.stopPropagation()}>
      <button className="admin-modal-close" aria-label="Закрыть окно" onClick={()=>setModal(null)}><MotionTextGlyph name="staff-close">×</MotionTextGlyph></button>
      {modal==='employee'&&<><h2>Сотрудник</h2><label>Имя<input value={formName} onChange={e=>setFormName(e.target.value)} placeholder="Имя и фамилия"/></label><label>Электронная почта<input value={formEmail} onChange={e=>setFormEmail(e.target.value)} placeholder="name@example.com"/></label><label>Роль<select value={formRole} onChange={e=>setFormRole(e.target.value)}><option>Администратор</option><option>Менеджер</option><option>Контент-менеджер</option></select></label><button className="admin-light-button" onClick={()=>{if(formName.trim()&&formEmail.includes('@'))setEmployees(old=>[...old,{id:Math.max(0,...old.map(x=>x.id))+1,name:formName,email:formEmail,role:formRole,active:true,last:'Только что'}]);setModal(null);}}>Сохранить сотрудника</button></>}
      {modal==='key'&&<><h2>{generatedKey?'Ключ доступа создан':'Создать ключ доступа'}</h2><p>{generatedKey?'Скопируйте ключ — он больше не будет показан полностью.':'Укажите роль и параметры ключа доступа.'}</p>{generatedKey?<div className="generated-key">{generatedKey}</div>:<label>Роль<select value={formRole} onChange={e=>setFormRole(e.target.value)}><option>Менеджер</option><option>Администратор</option><option>Контент-менеджер</option></select></label>}<button className="admin-light-button" onClick={()=>{setGeneratedKey('');setModal(null);}}>Готово</button></>}
      {modal==='content'&&<><h2>Страница сайта</h2><label>Название<input value={formPage} onChange={e=>setFormPage(e.target.value)} placeholder="Название страницы"/></label><label>Адрес<input value={formPath} onChange={e=>setFormPath(e.target.value)} placeholder="/page"/></label><button className="admin-light-button" onClick={()=>{if(formPage.trim()&&formPath.trim())setPages(old=>[...old,{id:Math.max(0,...old.map(x=>x.id))+1,name:formPage,path:formPath,kind:'Информационная',updated:'Сегодня',status:'Черновик'}]);setModal(null);}}>Сохранить</button></>}
      {modal==='order'&&selectedOrder&&<><h2>Заказ №{selectedOrder.id}</h2><p>Покупатель: {selectedOrder.customer}</p><p>Сумма: {selectedOrder.amount}</p><label>Статус<select value={selectedOrder.status} onChange={e=>setSelectedOrder({...selectedOrder,status:e.target.value as Order['status']})}><option>Новый</option><option>В обработке</option><option>Завершён</option><option>Отменён</option></select></label><button className="admin-light-button" onClick={()=>{if(selectedOrder)setOrders(old=>old.map(o=>o.id===selectedOrder.id?selectedOrder:o));setModal(null);}}>Сохранить статус</button></>}
    </div></div>}
  </div>;
}
