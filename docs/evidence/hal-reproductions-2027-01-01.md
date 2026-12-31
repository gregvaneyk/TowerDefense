# Hal — independent regression reproductions (2027-01-01)

Audited exact source at `97e06f55f44703612e52f20cb63c9ebc17641162`; all test profiles and save files synthetic.

## S09 — active-run import overwrite

Built `dist/`, served using `node scripts/launch.mjs --port=4189 --no-open`, launched Playwright Firefox 162.0.1.
At 1440×900: title → New Vigil → Begin Vigil → dismiss guidance → place Ranger at cell (9,5) → wait for autosave →
press P → Settings → import a complete valid v1 backup built with `createBackup`/`createGame` (Sundered Reach,
Wanderer, prep, `savedAt: 123456`, Frostgate Warden cleared in progress). Confirm Replace and wait for title success.
Observed after reload:

```json
{"expectedMap":"sundered","actualMap":"frostgate","expectedSavedAt":123456,"actualSavedAt":1798756438602,"preImportMap":"frostgate","notice":"Backup imported. Campaign records, settings and saved vigil were replaced; an automatic copy of your previous local data was kept."}
```

`src/App.tsx` `confirmImport()` calls `applyBackup` then `window.location.reload()` with `runActiveRef.current` still true;
`persistHidden()` registered for pagehide and visibilitychange saves the old active run. `src/state/backup.ts` itself uses
`saveRun` which assigns `Date.now()` instead of preserving imported savedAt. No product code changed in the audit.

## S10 — import write failures / corruption recovery

Run from repo root using `node --import tsx --input-type=module` (equivalent to local TS loading; sandbox blocks tsx CLI IPC).
This is a synthetic localStorage mock, no actual player files. Code used:

```js
import {createBackup,applyBackup,PRE_IMPORT_BACKUP_KEY} from './src/state/backup.ts';
import {defaultProgress,defaultSettings,STORAGE_KEYS} from './src/state/storage.ts';
const old=defaultProgress();old.maps.frostgate.cleared.warden=true;
const fresh=defaultProgress();
const p=STORAGE_KEYS.progress,s=STORAGE_KEYS.settings;
const backup=createBackup(fresh,{...defaultSettings(),musicVolume:7},null);
for(const mode of ['all-writes-fail','pre-import-backup-fails','settings-write-fails']) {
  const raw=new Map([[p,JSON.stringify(old)],[s,JSON.stringify(defaultSettings())]]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>raw.get(k)??null,
    setItem(k,v){if(mode==='all-writes-fail'||mode==='pre-import-backup-fails'&&k===PRE_IMPORT_BACKUP_KEY||mode==='settings-write-fails'&&k===s)throw new Error('QuotaExceededError');raw.set(k,String(v))},
    removeItem:k=>raw.delete(k)
  }});
  const result=applyBackup(backup);
  console.log(JSON.stringify({mode,result,oldProgressPreserved:JSON.parse(raw.get(p)).maps.frostgate.cleared.warden===true,musicVolume:JSON.parse(raw.get(s)).musicVolume,preImportBackupExists:raw.has(PRE_IMPORT_BACKUP_KEY)}));
}
```

Actual output:

```json
{"mode":"all-writes-fail","result":{"ok":true,"preImportBackupSaved":false},"oldProgressPreserved":true,"musicVolume":62,"preImportBackupExists":false}
{"mode":"pre-import-backup-fails","result":{"ok":true,"preImportBackupSaved":false},"oldProgressPreserved":false,"musicVolume":7,"preImportBackupExists":false}
{"mode":"settings-write-fails","result":{"ok":true,"preImportBackupSaved":true},"oldProgressPreserved":false,"musicVolume":62,"preImportBackupExists":true}
```

The storage helpers swallow write/remove errors, so `applyBackup`'s try/catch does not catch them. A separate corruption
repro: mock `setItem` to throw only for `STORAGE_KEYS.recovery.run`, seed run with `{broken old vigil`, call `loadAppData()`
then `clearSavedRun()`. Observed:

```json
{"beforeClear":{"notice":"the stored text is not valid JSON","backupKey":"frostfall.recovery.run.v1","raw":"{broken old vigil","backup":null}}
{"afterClear":{"original":null,"backup":null}}
```

Original and backup both absent after clear. This violates the asserted recovery-copy guarantee.

## S12 — focus trap escape

Production Firefox, title/campaign → Settings → valid backup file selected; confirmation receives initial Cancel focus.
Press Tab, Tab, Shift+Tab while confirmation remains on screen; focus leaves the alertdialog and enters Settings behind it.
Escape dismisses import and leaves Settings open. The new confirmation uses separate listeners rather than the existing
modal stack (`src/ui/screens.tsx`). Actual focus observations:

```json
{"initial":{"text":"Cancel — keep my data","inAlertDialog":true,"inSettings":false,"tag":"BUTTON"},"tab1":{"text":"","inAlertDialog":false,"inSettings":true,"tag":"BUTTON"},"tab2":{"text":"Tune the evening to your liking. Changes are saved to this device as you make them.Sound A","inAlertDialog":false,"inSettings":true,"tag":"DIV"},"shiftTab":{"text":"Done","inAlertDialog":false,"inSettings":true,"tag":"BUTTON"}}
{"afterEscape":{"importDialog":0,"settingsDialog":1}}
```

## S14 — responsive layout

Firefox production boot, fresh context per viewport; title/campaign/game `documentElement.scrollWidth` and canvas client
rects, no debug global, zero page/console errors and failed requests:

| Viewport | Title width | Campaign width | Live game width | Canvas client size |
| --- | --- | --- | --- | --- |
| 1440×900 | 1440 | 1440 | 1440 | 994.5×559.4 |
| 1024×768 | 1024 | 1024 | 1024 | 660×371.25 |
| 390×844 | 390 | 390 | **523** | 372×209.25 |

Sighted screenshots confirm clipping of top-bar buttons at 390×844; desktop UI preserves the frost-and-ember design.
No claim of full accessibility or touch certification.
