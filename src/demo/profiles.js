// Perfiles exclusivamente ficticios del preview aislado.
export const DEMO_PROFILES = Object.freeze([
  { id:'demo-santiago', name:'Santiago', email:'santiago@demo.local', role:'admin', active:true, defaultLens:'Dirección', economics_read:true, economics_write:true },
  { id:'demo-mauricio-admin', name:'Mauricio (Admin)', email:'mauricio-admin@demo.local', role:'admin', active:true, defaultLens:'Finanzas', economics_read:true, economics_write:true },
  { id:'demo-luis-eduardo', name:'Luis Eduardo (Admin)', email:'luis-eduardo@demo.local', role:'admin', active:true, defaultLens:'Operación', economics_read:true, economics_write:true },
  { id:'demo-thiago', name:'Thiago', email:'thiago@demo.local', role:'admin', active:true, defaultLens:'Dirección' },
  { id:'demo-mau', name:'Mau', email:'mau@demo.local', role:'admin', active:true, defaultLens:'Finanzas', economics_read:true, economics_write:false },
  { id:'demo-otro-admin', name:'Otro Admin', email:'otro-admin@demo.local', role:'admin', active:true, defaultLens:'Dirección' },
  { id:'demo-eduardo', name:'Eduardo', email:'eduardo@demo.local', role:'empleado', active:true, defaultLens:'Operación' },
  { id:'demo-mauricio', name:'Mauricio', email:'mauricio@demo.local', role:'empleado', active:true, defaultLens:'Comercial' },
  { id:'demo-victoria', name:'Victoria', email:'victoria@demo.local', role:'empleado', active:true, defaultLens:'Operación' },
]);

export const DEMO_DEFAULT_PROFILE_ID = 'demo-santiago';
