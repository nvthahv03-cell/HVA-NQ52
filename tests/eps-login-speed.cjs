// EPS login acceleration: synthetic byte-equivalence and speed regression only.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{performance}=require('node:perf_hooks');
const src=fs.readFileSync(path.resolve(__dirname,'../backend/compact/00_EPS_CORE.gs'),'utf8');
const signed=b=>Array.from(b,x=>x>127?x-256:x);
const utilities={DigestAlgorithm:{SHA_256:'sha256'},newBlob:s=>({getBytes:()=>signed(Buffer.from(s,'utf8'))}),computeHmacSha256Signature:(v,k)=>signed(crypto.createHmac('sha256',Buffer.from(k)).update(Buffer.from(v)).digest()),computeDigest:(_,v)=>signed(crypto.createHash('sha256').update(Buffer.from(v)).digest())};
const pepper='synthetic-only-test-pepper-0123456789';
const {derive,hash,check}=new Function('Utilities','PropertiesService',src+'\nreturn {derive:epsPwdDerive_,hash:nqPwdHash_,check:nqPwdCheck_};')(utilities,{getScriptProperties:()=>({getProperty:k=>k==='NQ52_AUTH_PEPPER'?pepper:null})});
let count=0;const cases=[];
function exact(key,salt,rounds){
 const expected=crypto.pbkdf2Sync(key,salt,rounds,32,'sha256').toString('hex');
 assert.equal(derive(signed(key),signed(salt),rounds),expected);count++;
}
for(const len of [0,1,31,32,63,64,65,80,128,256]){
 const key=Buffer.from(Array.from({length:len},(_,i)=>(i*197+31)%256));
 for(const rounds of [1,2,3,31,128])exact(key,Buffer.from('EPS synthetic 🧪 '+len),rounds);
}
for(const [key,salt,rounds] of [
 [Buffer.from('Mật khẩu cá nhân EPS 🔑'),Buffer.from('muối giả định'),12000],
 [Buffer.alloc(64,0xff),Buffer.alloc(65,0x80),12000],
 [Buffer.alloc(65,0xce),Buffer.alloc(128,0xff),12001],
 [Buffer.from(''),Buffer.from(''),12000],
 [Buffer.from('EPS synthetic'),Buffer.alloc(0),12000]])exact(key,salt,rounds);
const password='Giả định@123🔑',salt='salt-0123456789-TEST',rounds=12000;
const expected=crypto.pbkdf2Sync(Buffer.from(pepper+'\u0000'+password),Buffer.from(salt),rounds,32,'sha256').toString('hex');
assert.equal(hash(password,salt,rounds),expected);count++;
assert.equal(check({hash:expected,salt,rounds},password),true);count++;
assert.equal(check({hash:expected,salt,rounds},password+'X'),false);count++;
assert.throws(()=>hash(password,salt,11999),/CONFIG_REQUIRED/);count++;
assert.throws(()=>hash(password,salt,12000.5),/CONFIG_REQUIRED/);count++;
assert.throws(()=>hash(password,salt,600001),/CONFIG_REQUIRED/);count++;
// Benchmark only the derivation, not Apps Script or live login.
const key=signed(Buffer.from(pepper+'\u0000'+password)),saltBytes=signed(Buffer.from(salt));
function native(){let b=utilities.computeHmacSha256Signature(saltBytes.concat([0,0,0,1]),key),acc=b.map(x=>x&255);for(let i=1;i<rounds;i++){b=utilities.computeHmacSha256Signature(b,key);for(let j=0;j<acc.length;j++)acc[j]^=b[j]&255;}return Buffer.from(acc).toString('hex');}
let t=performance.now();const a=native(),nativeMs=performance.now()-t;t=performance.now();const b=derive(key,saltBytes,rounds),optimizedMs=performance.now()-t;assert.equal(a,b);count++;
console.log(JSON.stringify({status:'PASS',tests:count,rounds,nativeMs:Math.round(nativeMs*10)/10,optimizedMs:Math.round(optimizedMs*10)/10,environment:'Node synthetic, not Apps Script',realDatabaseWrites:0}));
