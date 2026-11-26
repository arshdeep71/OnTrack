import fs from 'node:fs';

const file = new URL('./public/jira-reference.html', import.meta.url);
let html = fs.readFileSync(file, 'utf8');
const logo = () => `<span role="img" aria-label="OnTrack logo" style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:8px;background:#246bdb"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 18V7h6l4 4" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="1.7" fill="white"/><path d="m15.5 15 2 2 3.5-4" stroke="white" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
html = html.replace(/<a(?=[^>]*aria-label="Atlassian logo")([^>]*)>[\s\S]*?<\/a>/i, (_all, attrs) => `<a${attrs.replace(/aria-label="[^"]*"/i,'aria-label="OnTrack home"').replace(/data-product-key="[^"]*"/i,'data-product-key="ontrack"')}>${logo()}</a>`);
html = html.replace(/<a(?=[^>]*navigation-bar-logo-link)([^>]*)>[\s\S]*?<\/a>/i, (_all, attrs) => `<a${attrs.replace(/href="[^"]*"/i,'href="/"').replace(/aria-label="[^"]*"/i,'aria-label="OnTrack"').replace(/data-label="[^"]*"/i,'data-label="OnTrack"').replace(/data-product-key="[^"]*"/i,'data-product-key="ontrack"')}>${logo()}<span style="font-family:'Charlie Display','Atlassian Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:22px;font-weight:450;margin-left:9px;letter-spacing:-.55px;color:#101214">OnTrack</span></a>`);
html = html.replace(/<span role="img" aria-label="OnTrack logo" style="[^"]*">[\s\S]*?<\/span>/g, logo());
html = html.replace(/Atlassian|Jira/g, 'OnTrack');
fs.writeFileSync(file, html);
console.log('Rebranded captured header and visible page copy.');
