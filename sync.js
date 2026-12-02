import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.95.3';
const URL='https://qipehiponaqgtxjqsnre.supabase.co';
const KEY='sb_publishable__oFOAZBK3pwIzTGdYliYjQ_TkGpvuzx';
const client=createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let user=null,busy=false,queued=false;
function state(msg,kind=''){$('syncStatus').textContent=msg;$('syncStatus').dataset.kind=kind;}
function show(){ $('signedOut').hidden=!!user;$('signedIn').hidden=!user;$('syncUser').textContent=user?.email||'';}
function toRow(e){return {id:String(e.id),user_id:user.id,date:e.date,description:String(e.description||'Expense'),amount:Number(e.amount),category:String(e.category||'Other'),status:e.status==='pending'?'pending':'paid',subcategory:String(e.subcategory||''),created_at:validDate(e.createdAt)};}
function validDate(x){return x&&!isNaN(Date.parse(x))?new Date(x).toISOString():new Date().toISOString();}
function toLocal(e){return {id:e.id,date:e.date,description:e.description,amount:Number(e.amount),category:e.category,subcategory:e.subcategory||'',status:e.status,createdAt:e.created_at};}
async function sync(){
 if(!user)return;if(busy){queued=true;return}
 busy=true;queued=false;state('Syncing…');
 try{
  // Upload local records before pulling, so no device's unsynced records are overwritten.
  const local=window.ledgerBridge.getEntries().filter(e=>e.id&&e.date&&Number(e.amount)>0);
  for(let i=0;i<local.length;i+=100){
   const rows=local.slice(i,i+100).map(toRow);
   const {error}=await client.from('ledger_entries').upsert(rows,{onConflict:'id',ignoreDuplicates:true});
   if(error)throw error;
  }
  let all=[],from=0;
  while(true){
   const {data,error}=await client.from('ledger_entries').select('id,date,description,amount,category,subcategory,status,created_at').order('date',{ascending:false}).range(from,from+999);
   if(error)throw error;
   all.push(...data);if(data.length<1000)break;from+=1000;
  }
  const merged=window.ledgerBridge.mergeEntries(all.map(toLocal));if(merged===false)throw Error('Could not save downloaded records locally. Export a JSON backup before retrying.');
  state('Synced ✓ · '+all.length+' cloud records','ok');
 }catch(e){state('Sync failed: '+e.message+' · Local records kept. Retry when online.','error')}
 finally{busy=false;if(queued&&user){queued=false;setTimeout(sync,250)}}
}
$('passwordLogin').addEventListener('click',async()=>{
 const email=$('loginEmail').value.trim(),password=$('loginPassword').value;
 if(!email||!password){state('Enter your email and password.','error');return}
 $('passwordLogin').disabled=true;state('Signing in…');
 try{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;$('loginPassword').value='';state('Signed in. Sync starting…');setTimeout(sync,0)}
 catch(e){state('Password sign-in failed: '+e.message,'error')}
 finally{$('passwordLogin').disabled=false}
});
$('setPassword').addEventListener('click',async()=>{
 if(!user){state('Sign in first to set a password.','error');return}
 const password=$('newPassword').value;
 if(password.length<8){state('Use a password with at least 8 characters.','error');return}
 $('setPassword').disabled=true;state('Saving password…');
 try{const {error}=await client.auth.updateUser({password});if(error)throw error;$('newPassword').value='';state('Password saved ✓. Use this email and password inside your Home Screen app.')}
 catch(e){state('Could not save password: '+e.message,'error')}
 finally{$('setPassword').disabled=false}
});
$('sendLogin').addEventListener('click',async()=>{
 const email=$('loginEmail').value.trim();
 if(!/^\S+@\S+\.\S+$/.test(email)){state('Enter a valid email address.','error');return}
 $('sendLogin').disabled=true;state('Sending sign-in link…');
 try{
  const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:'https://commiejam.github.io/commies-ledger/'}});
  if(error)throw error;
  state('Check your email for the sign-in link. Open it on this device.');
 }catch(e){state('Sign-in error: '+e.message,'error')}
 finally{$('sendLogin').disabled=false}
});
$('logoutBtn').addEventListener('click',async()=>{await client.auth.signOut();user=null;show();state('Signed out. Local records remain on this device.');});
$('syncNow').addEventListener('click',sync);
window.addEventListener('ledger-local-change',()=>{if(user)sync()});
window.addEventListener('online',()=>{if(user)sync()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)sync()});
client.auth.onAuthStateChange((event,session)=>{const old=user?.id;user=session?.user||null;show();if(user&&(!old||old!==user.id)){setTimeout(sync,0)}if(!user)state('Sign in to synchronize between devices.');});
const {data,error}=await client.auth.getSession();
if(error)state('Authentication error: '+error.message,'error');
else {user=data.session?.user||null;show();if(user)sync();else state('Sign in to synchronize between devices.')}
