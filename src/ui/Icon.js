import {h} from '../lib/core.js';

const paths={
 plans:'M4 3h16v18H4z M8 8h5 M8 12h8 M8 16h6',
 dashboard:'M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z',
 work:'M4 6h2l2-3h8l2 3h2v15H4z M8 12l3 3 5-6',
 commercial:'M3 18l6-7 4 3 8-10 M15 4h6v6 M3 21h18',
 projects:'M3 5h7l2 3h9v12H3z M3 11h18',
 inventory:'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M8 5l9 5',
 catalog:'M3 4h7l2 2 2-2h7v16h-7l-2 1-2-1H3z M12 6v15',
 companies:'M3 21h18 M5 21V3h10v18 M15 10h5v11 M8 7h1m3 0h0 M8 11h1m3 0h0 M8 15h1m3 0h0',
 more:'M4 6h16 M4 12h16 M4 18h16',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
 arrow:'M9 5l7 7-7 7',plus:'M12 4v16M4 12h16',calendar:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
 risk:'M12 3L2 21h20z M12 9v5 M12 17v.3',check:'M4 12l5 5L20 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2'
};
export default function Icon({name,size=18}){
 if(!paths[name])return null;
 return h('svg',{'aria-hidden':true,width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinejoin:'round',strokeLinecap:'round'},h('path',{d:paths[name]}));
}
