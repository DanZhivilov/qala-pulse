import { documentHtml } from '../../cloud/document';
export const dynamic='force-dynamic';
export function GET(){return new Response(documentHtml.replace('</head>','<script>window.__QALA_PUBLIC_DEMO__=true</script></head>'),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});}
