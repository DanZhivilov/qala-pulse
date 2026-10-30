import { landingHtml } from '../cloud/landing-document';
export const dynamic='force-dynamic';
export function GET(){return new Response(landingHtml,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});}
