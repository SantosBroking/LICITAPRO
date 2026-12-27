import monthlyEmail from '../api/monthly-email.js';
function install(env={}){
  process.env.VERCEL_ENV=env.LP_DEPLOY_ENV==='production'?'production':'preview';
  if(env.CRON_SECRET) process.env.CRON_SECRET=String(env.CRON_SECRET);
  else delete process.env.CRON_SECRET;
  if(env.RESEND_API_KEY!=null) process.env.RESEND_API_KEY=String(env.RESEND_API_KEY);
  else delete process.env.RESEND_API_KEY;
}
function resAdapter(){let code=200;return{status(c){code=Number(c)||500;return this;},json(payload){return{status:code,payload};}};}
export default{
  async scheduled(_event,env,ctx){
    install(env);
    const task=Promise.resolve(monthlyEmail({method:"GET",headers:{authorization:"Bearer "+env.CRON_SECRET}},resAdapter()));
    ctx.waitUntil(task);
    return task;
  },
};
