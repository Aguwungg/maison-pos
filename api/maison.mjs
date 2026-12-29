import pg from 'pg';
import {attachDatabasePool,ipAddress} from '@vercel/functions';
import engine from '../web/engine.js';
import security from '../lib/security.cjs';
import {postgresStore} from '../lib/postgres.cjs';
import {portalHandler,portalOptions} from '../lib/vercel-portal.cjs';

let handler;
export default {
  async fetch(request){
    if(!handler){
      try {
        const options=portalOptions(process.env);
        const pool=new pg.Pool({connectionString:options.databaseUrl,max:3,connectionTimeoutMillis:7000,idleTimeoutMillis:5000});
        pool.on('error',error=>console.error('Maison PostgreSQL idle connection:',error.code||error.name));
        attachDatabasePool(pool);
        handler=portalHandler(postgresStore(pool,options.scope,()=>engine.initial(security,options)),options,ipAddress);
      }catch(error){
        if(!error.status)console.error('Maison startup failed:',error.code||error.name);
        return Response.json({error:error.status?error.message:'Konfigurasi portal belum siap.'},{status:503,headers:{'Cache-Control':'no-store'}});
      }
    }
    return handler(request);
  }
};
