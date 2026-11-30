(() => {
 const url=window.MYVAULT_SUPABASE_URL, key=window.MYVAULT_SUPABASE_ANON_KEY;
 const configured=()=>url&&key&&!url.includes('PASTE_')&&!key.includes('PASTE_');
 const client=()=>configured()&&window.supabase?.createClient?window.supabase.createClient(url,key):null;
 const isAuthPage=/login\.html$/i.test(location.pathname);
 if(isAuthPage){
  const root=document.getElementById('auth-root');let mode=new URLSearchParams(location.search).get('mode')==='signup'?'signup':'login';
  const render=()=>{root.innerHTML=`<section class="auth-card"><a class="auth-brand" href="MyVault.html"><span>▣</span> myvault</a><div class="auth-kicker">YOUR PERSONAL INVENTORY</div><h1>${mode==='login'?'Welcome back':'Create your account'}</h1><p class="auth-sub">${mode==='login'?'Sign in to continue to your personal vault.':'Start keeping every product, service and repair in one place.'}</p>${!configured()?'<div class="auth-notice">Supabase is not configured yet. Follow SETUP.md and add your project URL and publishable key in <b>supabase-config.js</b>.</div>':''}<form id="auth-form"><label>Email address</label><input name="email" type="email" autocomplete="email" placeholder="you@example.com" required><label>Password</label><input name="password" type="password" minlength="6" autocomplete="${mode==='login'?'current-password':'new-password'}" placeholder="At least 6 characters" required><button class="auth-submit" ${configured()?'':'disabled'}>${mode==='login'?'Sign in':'Create account'}</button></form><div id="auth-message" role="status"></div><div class="auth-switch">${mode==='login'?`New to MyVault? <a href="#" id="switch">Create an account</a>`:`Already have an account? <a href="#" id="switch">Sign in</a>`}</div><a class="auth-back" href="MyVault.html">← Back to MyVault</a></section>`;
   root.querySelector('#switch')?.addEventListener('click',e=>{e.preventDefault();mode=mode==='login'?'signup':'login';render()});
   root.querySelector('#auth-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),email=f.get('email'),password=f.get('password'),msg=root.querySelector('#auth-message'),sb=client();if(!sb){msg.textContent='Supabase setup is incomplete.';return}const submit=root.querySelector('.auth-submit');submit.disabled=true;submit.textContent='Please wait…';try{const result=mode==='login'?await sb.auth.signInWithPassword({email,password}):await sb.auth.signUp({email,password});if(result.error)throw result.error;if(mode==='signup'&&!result.data.session){msg.textContent='Account created. Check your email to confirm it, then sign in.';mode='login';render();return}location.href='MyVault.html'}catch(err){msg.textContent=err.message||'Authentication failed.';submit.disabled=false;submit.textContent=mode==='login'?'Sign in':'Create account'}});
  };render();
  if(configured())client().auth.getSession().then(({data})=>{if(data.session)location.replace('MyVault.html')});
  return;
 }
 // When configured, the dashboard requires a valid Supabase session.
 if(configured()){
  document.documentElement.style.visibility='hidden';
  const sb=client();sb.auth.getSession().then(({data,error})=>{if(error||!data.session){location.replace('login.html')}else{document.documentElement.style.visibility='visible'}});
  sb.auth.onAuthStateChange((event,session)=>{if(!session&&event==='SIGNED_OUT')location.replace('login.html')});
  window.myVaultSignOut=async()=>{const {error}=await sb.auth.signOut();if(error)alert(error.message);else location.replace('login.html')};
 } else {
  window.myVaultSignOut=()=>location.href='login.html';
 }
})();
