'use strict';
// A register transaction must see the last committed snapshot, even when Vercel runs it in a new instance.
function postgresStore(pool,scope,seed){
  let preparing;
  async function ensure(){
    if(!preparing)preparing=(async()=>{
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(805218)');
        await client.query(`CREATE TABLE IF NOT EXISTS maison_state (
          scope text PRIMARY KEY, snapshot jsonb NOT NULL
        ); CREATE TABLE IF NOT EXISTS maison_replica_parts (
          scope text NOT NULL, upload_id text NOT NULL, part integer NOT NULL,
          total integer NOT NULL, payload bytea NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (scope,upload_id,part)
        ); CREATE INDEX IF NOT EXISTS maison_replica_parts_expiry ON maison_replica_parts(scope,uploaded_at)`);
        const current=await client.query('SELECT 1 FROM maison_state WHERE scope=$1',[scope]);
        if(!current.rowCount)await client.query('INSERT INTO maison_state (scope,snapshot) VALUES ($1,$2)',[scope,JSON.stringify(seed())]);
        await client.query('COMMIT');
      }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
      finally{client.release();}
    })().catch(error=>{preparing=null;throw error;});
    return preparing;
  }
  async function read(operation){
    await ensure();
    const result=await pool.query('SELECT snapshot FROM maison_state WHERE scope=$1',[scope]);
    return operation(result.rows[0].snapshot);
  }
  async function write(operation){
    await ensure();
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const original=await client.query('SELECT snapshot FROM maison_state WHERE scope=$1 FOR UPDATE',[scope]);
      const result=operation(original.rows[0].snapshot);
      if(result.data)await client.query('UPDATE maison_state SET snapshot=$2 WHERE scope=$1',[scope,JSON.stringify(result.data)]);
      await client.query('COMMIT');
      return result;
    }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
    finally{client.release();}
  }
  return {
    read,write,
    async savePart(id,part,total,payload){
      await ensure();
      if(part===0)await pool.query("DELETE FROM maison_replica_parts WHERE scope=$1 AND uploaded_at<now()-interval '1 hour'",[scope]);
      await pool.query('INSERT INTO maison_replica_parts (scope,upload_id,part,total,payload) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (scope,upload_id,part) DO NOTHING',[scope,id,part,total,payload]);
    },
    async parts(id){
      await ensure();
      return (await pool.query('SELECT part,total,payload FROM maison_replica_parts WHERE scope=$1 AND upload_id=$2 ORDER BY part',[scope,id])).rows;
    },
    async clearParts(id){await pool.query('DELETE FROM maison_replica_parts WHERE scope=$1 AND upload_id=$2',[scope,id]);},
  };
}
module.exports={postgresStore};
