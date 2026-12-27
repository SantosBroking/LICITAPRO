import pg from '../server/operations/node_modules/pg/lib/index.js';
import {config,seed} from './operations-lab.mjs';
const pool=new pg.Pool(config(process.argv[2],process.argv[3],'postgres'));
try{await seed(pool);}finally{await pool.end();}
