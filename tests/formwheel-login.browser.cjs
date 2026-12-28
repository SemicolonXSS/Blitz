// Mock-only browser verification. No production Firebase requests or account changes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const base='https://semicolonxss.github.io/Blitz/';
const authModule=`
const read=()=>JSON.parse(localStorage.getItem('fixture:auth')||'null');
const auth={currentUser:read(),authStateReady:async()=>{}};
let listeners=[];
window.__authCalls=[];
function emit(user){localStorage.setItem('fixture:auth',JSON.stringify(user));auth.currentUser=user;listeners.forEach(fn=>fn(user));}
export const getAuth=()=>auth;
export const browserLocalPersistence={kind:'LOCAL'};
export async function setPersistence(a,p){window.__authCalls.push(['persistence',p.kind]);}
export function onAuthStateChanged(a,fn){listeners.push(fn);queueMicrotask(()=>fn(auth.currentUser));}
export class GoogleAuthProvider{}
export async function signInWithPopup(){window.__authCalls.push(['google']);emit({uid:'member-a',email:'a@example.test',displayName:'Member A',isAnonymous:false});}
export async function signInWithEmailAndPassword(a,email){window.__authCalls.push(['legacy']);emit({uid:'legacy-account',email,displayName:'Legacy Member',isAnonymous:false});}
export async function signOut(){emit(null);}
window.__switchUser=emit;`;
const dbModule=`
const getRows=()=>JSON.parse(localStorage.getItem('fixture:rows')||'{}');
const saveRows=rows=>localStorage.setItem('fixture:rows',JSON.stringify(rows));
const log=(kind,p)=>{let a=JSON.parse(sessionStorage.getItem('fixture:calls')||'[]');a.push([kind,p]);sessionStorage.setItem('fixture:calls',JSON.stringify(a));};
const snap=value=>({val:()=>value,exists:()=>value!==null&&value!==undefined});
export const getDatabase=()=>({});
export const ref=(db,path)=>({path});
export async function get(r){log('get',r.path);return snap(getRows()[r.path]??null);}
export async function set(r,value){log('set',r.path);const rows=getRows();rows[r.path]=value;saveRows(rows);}
export async function runTransaction(r,fn){log('transaction',r.path);if(localStorage.getItem('fixture:deny')==='1'){const e=Error('Permission denied');e.code='PERMISSION_DENIED';throw e;}const rows=getRows();const value=fn(rows[r.path]??null);rows[r.path]=value;saveRows(rows);return {committed:true,snapshot:snap(value)};}
export const update=set;
export const push=r=>({path:r.path+'/fixture-history-item'});
export const query=r=>r;
export const orderByChild=v=>v;
export const limitToLast=v=>v;
export const onDisconnect=()=>({set:async()=>{}});
export const serverTimestamp=()=>Date.now();
`;
const moduleResponse={
 'firebase-app.js':"export const initializeApp=config=>{window.__firebaseConfig=config;return {config};};",
 'firebase-auth.js':authModule,'firebase-database.js':dbModule,
 'firebase-analytics.js':'export const getAnalytics=()=>null;export const logEvent=()=>{};'
};
const member={uid:'member-a',email:'a@example.test',displayName:'Member A',isAnonymous:false};
const memberB={uid:'member-b',email:'b@example.test',displayName:'Member B',isAnonymous:false};
const guest={uid:'guest-a',email:null,isAnonymous:true};
async function fixture(browser,width,user,deny=false){
 const context=await browser.newContext({viewport:{width,height:820}});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin==='https://www.gstatic.com'&&moduleResponse[url.pathname.split('/').pop()])return route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:moduleResponse[url.pathname.split('/').pop()]});
  if(url.origin==='https://semicolonxss.github.io'&&url.pathname==='/Blitz/')return route.fulfill({status:200,contentType:'text/html',body:html});
  return route.abort();
 });
 await context.addInitScript(({user,deny})=>{
  if(sessionStorage.getItem('fixture:seeded'))return;
  sessionStorage.setItem('fixture:seeded','1');
  localStorage.setItem('fixture:auth',JSON.stringify(user));
  if(deny)localStorage.setItem('fixture:deny','1');
  const d=new Date(),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const wallet=(balance,email)=>({balance,streak:4,lastLoginDate:today,createdAt:1,updatedAt:2,...(email?{email}:{})});
  localStorage.setItem('fixture:rows',JSON.stringify({
    'blitzCasino/accounts/member-a':wallet(1234,'a@example.test'),
    'blitzCasino/profiles/member-a':{nickname:'Original A',xp:100,wins:3,totalGames:6,vault:123},
    'blitzCasino/history/member-a':{old:{game:'dice',result:'old',delta:5,bet:5,createdAt:1}},
    'blitzCasino/accounts/member-b':wallet(5678),
    'blitzCasino/profiles/member-b':{nickname:'Separate B',xp:0,wins:0,totalGames:0,vault:0},
    'blitzCasino/accounts/legacy-account':wallet(4321,'old@example.test'),
    'blitzCasino/profiles/legacy-account':{nickname:'Legacy Record',totalGames:7}
  }));
 },{user,deny});
 const page=await context.newPage();page.on('dialog',dialog=>dialog.accept());
 await page.goto(base);
 return {page,context};
}
const wait=async(page,selector)=>page.locator(selector).waitFor({state:'visible'});
const calls=page=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture:calls')||'[]'));
async function unchangedPrivacy(page){
 const requests=await calls(page);
 assert.ok(requests.every(([,p])=>!p.includes('leaderboard')&&!p.includes('formwheelI/')&&!p.includes('casinoV2/')&&!p.includes('predictRanked')));
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.FORMWHEEL_CHROMIUM?{executablePath:process.env.FORMWHEEL_CHROMIUM,args:['--no-sandbox']}:{})});
 try{
  for(const width of [320,390,1280]){
   // Existing Hub session: same UID, no extra Google prompt or signup, same old wallet/profile.
   let f=await fixture(browser,width,member);let page=f.page;
   await wait(page,'#gameArea');
   assert.equal(await page.locator('#balance').textContent(),'1234');
   assert.equal(await page.locator('#userName').textContent(),'Original A');
   assert.deepEqual(await page.evaluate(()=>window.__authCalls),[['persistence','LOCAL']]);
   assert.equal(await page.evaluate(()=>window.__firebaseConfig.projectId),'formwheel');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('fixture:rows'))['blitzCasino/accounts/member-a'].email),'a@example.test');
   await unchangedPrivacy(page);
   // Shared-origin auth change reloads and restores only the new UID.
   await page.evaluate(user=>window.__switchUser(user),memberB);
   await page.waitForFunction(()=>document.querySelector('#userName').textContent==='Separate B');
   await wait(page,'#gameArea');assert.equal(await page.locator('#balance').textContent(),'5678');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('fixture:rows'))['blitzCasino/accounts/member-a'].balance),1234);
   await f.context.close();
   // Anonymous Hub session must not create a Blitz wallet, then Google enters existing member.
   f=await fixture(browser,width,guest);page=f.page;await wait(page,'#authCard');
   assert.equal(await page.locator('#signupTab, #passwordConfirmInput').count(),0);
   assert.equal(await page.locator('#gameArea').isVisible(),false);
   await page.locator('#googleButton').waitFor({state:'visible'});
   assert.deepEqual(await calls(page),[]);
   await page.locator('#googleButton').click();await wait(page,'#gameArea');
   assert.equal(await page.locator('#balance').textContent(),'1234');await unchangedPrivacy(page);
   await f.context.close();
   // Legacy email login does not make a new account and retains its UID.
   f=await fixture(browser,width,null);page=f.page;await wait(page,'#authCard');
   await page.getByText('기존 이메일 계정으로 로그인',{exact:true}).click();
   await page.locator('#emailInput').fill('old@example.test');await page.locator('#passwordInput').fill('fixture-only');
   await page.locator('#authButton').click();await wait(page,'#gameArea');
   assert.equal(await page.locator('#balance').textContent(),'4321');assert.equal(await page.locator('#userName').textContent(),'Legacy Record');await unchangedPrivacy(page);
   await page.locator('#logoutBtn').click();await page.waitForFunction(()=>document.querySelector('#authCard').style.display==='block'&&!JSON.parse(localStorage.getItem('fixture:auth')));
   assert.equal(await page.locator('#gameArea').isVisible(),false);await f.context.close();
   // An auth success is not falsely reported as a successful private DB connection.
   f=await fixture(browser,width,member,true);page=f.page;
   await wait(page,'#retryAccountBtn');assert.equal(await page.locator('#gameArea').isVisible(),false);
   assert.match(await page.locator('#cloudStatus').textContent(),/로그인은 완료됐지만/);
   await page.evaluate(()=>localStorage.removeItem('fixture:deny'));await page.locator('#retryAccountBtn').click();await wait(page,'#gameArea');
   assert.equal(await page.locator('#balance').textContent(),'1234');await unchangedPrivacy(page);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await f.context.close();
   console.log('PASS '+width+'px: shared session, UID isolation, anonymous exclusion, Google/legacy sign-in, sign-out, permission failure/retry, privacy.');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
