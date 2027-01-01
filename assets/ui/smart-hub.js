'use strict';
// Entry points for the new optional smart modules; owner flags are honored.
const smartWords=(en,ur)=>S.lang==='ur'?ur:en;
function newSmartTools() {
  const items = [
    ['smartRom','rom',smartWords('Smart ROM Match','Smart ROM Match'),smartWords('Browse model-specific catalog notes','Model ke mutabiq catalog notes'),'smartRomOpen'],
    ['smartDownloads','download',smartWords('Smart Download Manager','Smart Download Manager'),smartWords('Progress, resume, storage and SHA-256','Progress, resume, storage aur SHA-256'),'smartDownloadsOpen'],
    ['snapshotLab','compare',smartWords('Before & After','Before aur After'),smartWords('Capture and compare real device readings','Device readings capture aur compare'),'snapshotLabOpen'],
    ['setupWizard','guide',smartWords('Setup wizard','Setup wizard'),smartWords('Permissions and first-backup checklist','Permissions aur first-backup checklist'),'setupWizardOpen'],
    ['offlineGuides','library',smartWords('Offline repair guides','Offline repair guides'),smartWords('Read safe V60 repair tips without internet','Internet ke baghair safe V60 repair tips'),'setupGuidesOpen']
  ].filter(x=>featureEnabled(x[0])&&typeof DO[x[4]]==='function');
  return (items.length ? '<h2>'+smartWords('Smart tools','Smart tools')+'</h2>'+rows(items.map(x=>row(x[1],x[2],x[3],x[4])).join('')) : '') + (typeof premiumHubEntry === 'function' ? premiumHubEntry() : '');
}

// Clearly labeled non-sensitive sample for the isolated preview. Production
// calls appsTab() and reads actual backups with the existing permission gates.
function appsDataPreview() {
  const labels = [['apps',smartWords('Installed apps & APKs','Installed apps aur APKs')],['key',smartWords('App data & logins','App data aur logins')],
    ['contacts',smartWords('Contacts','Contacts')],['sms',smartWords('Messages','Messages')],['calls',smartWords('Call history','Call history')],['wifi',smartWords('Wi-Fi settings','Wi-Fi settings')]];
  return '<h1>'+t('apps_data_title')+'</h1>'+
    note('alert', smartWords('Preview layout only','Sirf preview layout'), smartWords('No real apps, contacts, messages, calls or stored credentials are accessed in this preview.', 'Is preview mein asli apps, contacts, SMS, calls ya saved credentials access nahi hote.'), '', true)+
    '<h2>'+smartWords('Choose backup content','Backup content chunein')+'</h2>'+
    '<section class="gl pad">'+rows(labels.map(x=>row(x[0],x[1],smartWords('Available in the signed full app','Signed full app mein available'),'',{end:' '})).join(''))+'</section>'+
    '<div class="btns">'+btn(smartWords('Create backup','Backup banayein'),'appsPreviewDisabled',{icon:'backup',cls:'main',off:true})+
    btn(smartWords('Restore','Restore'),'appsPreviewDisabled',{icon:'restore',off:true})+'</div>'+
    '<h2>'+smartWords('Saved app backups','Saved app backups')+'</h2>'+note('lock','',smartWords('The preview does not read or modify your original 5.6 backup folder.','Preview original 5.6 backup folder ko read ya change nahi karta.'));
}
Object.assign(DO,{appsPreviewDisabled(){toast(smartWords('Write operations disabled in Preview','Preview mein write operations band hain'));}});
