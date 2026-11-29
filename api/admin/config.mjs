import { readAdminConfig } from '../../lib/admin-auth.mjs';

export default function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method !== 'GET') {res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed'});}
  const config = readAdminConfig();
  if(!config) return res.status(503).json({error:'Admin sign-in is not configured.'});
  // This publishable key is intentionally public; no secret or allowlist is returned.
  return res.status(200).json({publishableKey: config.publishableKey});
}
