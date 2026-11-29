import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAdminConfig, verifiedAdminEmail, requireAdmin } from '../lib/admin-auth.mjs';
const env = {CLERK_PUBLISHABLE_KEY:'pk_test_demo',CLERK_SECRET_KEY:'sk_test_demo',ADMIN_AUTH_ORIGINS:'https://directory.example.test',ADMIN_AUTH_EMAILS:'admin@example.test',VERCEL_ENV:'preview'};
const user = {primaryEmailAddressId:'e_1',emailAddresses:[{id:'e_1',emailAddress:'ADMIN@example.test',verification:{status:'verified'}}]};
test('missing settings fail closed and production requires live Clerk keys',()=>{
  assert.equal(readAdminConfig({}),null);
  assert.equal(readAdminConfig({...env,VERCEL_ENV:'production'}),null);
  assert.equal(readAdminConfig({...env,ADMIN_AUTH_ORIGINS:'https://directory.example.test/some/path'}),null);
  assert.equal(readAdminConfig({...env,ADMIN_AUTH_ORIGINS:'http://directory.example.test'}),null);
  assert.ok(readAdminConfig(env));
});
test('only verified exact primary email and non-locked accounts authorize',()=>{
  const allowed=new Set(['admin@example.test']);
  assert.equal(verifiedAdminEmail(user,allowed),'admin@example.test');
  assert.equal(verifiedAdminEmail({...user,locked:true},allowed),null);
  assert.equal(verifiedAdminEmail({...user,emailAddresses:[{...user.emailAddresses[0],verification:{status:'unverified'}}]},allowed),null);
  assert.equal(verifiedAdminEmail({...user,primaryEmailAddressId:'different'},allowed),null);
  assert.equal(verifiedAdminEmail(user,new Set(['different@example.test'])),null);
});
function response(){return {code:null,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};}
const request={headers:{host:'directory.example.test',authorization:'Bearer test-session'}};
const signedIn={isAuthenticated:true,toAuth:()=>({userId:'u_1',sessionId:'s_1'})};
test('authorized named account is resolved through provider and canonical email',async()=>{
  const res=response();
  const identity=await requireAdmin(request,res,{env,clientFactory:()=>({
    authenticateRequest:async(req,opts)=>{assert.equal(req.headers.get('authorization'),'Bearer test-session');assert.deepEqual(opts.authorizedParties,['https://directory.example.test']);assert.equal(opts.acceptsToken,'session_token');return signedIn;},
    users:{getUser:async(id)=>{assert.equal(id,'u_1');return user;}}
  })});
  assert.deepEqual(identity,{userId:'u_1',email:'admin@example.test'});
  assert.equal(res.headers['Cache-Control'],'no-store');
});
test('unauthenticated access returns 401, unrelated verified accounts 403, unavailable provider 503',async()=>{
  let res=response();assert.equal(await requireAdmin({headers:{host:'directory.example.test'}},res,{env}),null);assert.equal(res.code,401);
  res=response();assert.equal(await requireAdmin(request,res,{env,clientFactory:()=>({authenticateRequest:async()=>({isAuthenticated:false})})}),null);assert.equal(res.code,401);
  res=response();assert.equal(await requireAdmin(request,res,{env,clientFactory:()=>({authenticateRequest:async()=>signedIn,users:{getUser:async()=>({...user,emailAddresses:[{...user.emailAddresses[0],emailAddress:'other@example.test'}]})}})}),null);assert.equal(res.code,403);
  res=response();assert.equal(await requireAdmin(request,res,{env,clientFactory:()=>({authenticateRequest:async()=>{throw Error('provider unavailable')}})}),null);assert.equal(res.code,503);
});
