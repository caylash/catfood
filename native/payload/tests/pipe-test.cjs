const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRuntime } = require('../../../runtime.cjs');
const { checkRuntime } = require('./runtime-checks.cjs');
const { checkJson } = require('./json-checks.cjs');
const { checkStatus } = require('./status-checks.cjs');
const { checkActions } = require('./action-checks.cjs');
const { checkUtf8 } = require('./utf8-checks.cjs');
const { checkWorld } = require('./world-checks.cjs');
const { profileFixture } = require('./profile-fixture.cjs');

const root = path.resolve(__dirname, '../../..');
const mapper = path.join(root, 'native/mapper/build/Release/catfood-mapper.exe');
const javaHome = 'C:/Program Files/Eclipse Adoptium/jdk-21.0.12.101-hotspot/bin';
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'catfood-pipe-'));
const host = path.join(__dirname, 'Host.java');
const oneclient = path.join(__dirname, 'oneclient', 'net', 'minecraft');
const scriptScenarios=process.argv.includes('--script-scenarios');
const missingGame=process.argv.includes('--missing-game');
const chatChecks=process.argv.includes('--chat');
const playerEventChecks=process.argv.includes('--player-events');
const recipeChecks=process.argv.includes('--recipes');
const fontChecks=process.argv.includes('--fonts');
const iconChecks=process.argv.includes('--icons')||fontChecks;
const lwjglJar=iconChecks?execFileSync('python',[path.join(__dirname,'../lwjgl_dependency.py'),'jar'],{encoding:'utf8'}).trim():null;
const lwjglNatives=iconChecks?execFileSync('python',[path.join(__dirname,'../lwjgl_dependency.py'),'natives',path.join(directory,'lwjgl-natives')],{encoding:'utf8'}).trim():null;
const raycastChecks=process.argv.includes('--raycast');
const displayChecks=process.argv.includes('--display');
const connectionChecks=process.argv.includes('--connection');
const scoreboardChecks=process.argv.includes('--scoreboard');
const inputApi=process.argv.includes('--input-api');
const resourceChecks=process.argv.includes('--resources');
const packetChecks=process.argv.includes('--packets');
const nettyJar=(packetChecks||chatChecks)?require('./netty-fixture.cjs').nettyFixtureJar():null;
const gsonJar=chatChecks?require('./gson-fixture.cjs').gsonFixtureJar():null;
const fixtureClasspath=[directory,nettyJar,gsonJar,lwjglJar].filter(Boolean).join(path.delimiter);
const profile=process.argv.find(arg=>arg.startsWith('--profile='))?.split('=')[1]||'oneclient';
execFileSync(path.join(javaHome, 'javac.exe'), ['-d', directory,...((nettyJar||lwjglJar)?['-cp',fixtureClasspath]:[]), host,...(inputApi?[path.join(__dirname,'input-api/Display.java')]:[]),
    path.join(__dirname,'Keyboard.java'),path.join(__dirname,'Mouse.java'),
    path.join(__dirname, 'oneclient', 'com', 'google', 'common', 'util', 'concurrent', 'ListenableFuture.java'),
    ...(missingGame?[]:profileFixture(profile,oneclient,path.join(directory,'sources'),{preciseNiceName:process.argv.includes('--precise-nice-name'),packets:packetChecks||chatChecks,chat:chatChecks,resources:resourceChecks,inputApi,scoreboard:scoreboardChecks,connection:connectionChecks,display:displayChecks,raycast:raycastChecks,icons:iconChecks,fonts:fontChecks,recipes:recipeChecks,playerEvents:playerEventChecks}))]);
const menu = process.argv.includes('--menu');
const emptyHand = process.argv.includes('--empty-hand');
const brokenItem = process.argv.includes('--broken-item');
const noWorld = process.argv.includes('--no-world');
const timeOverflow = process.argv.includes('--time-overflow');
const zeroState = process.argv.includes('--zero-state');
const flightState = process.argv.includes('--flight-state');
const brokenDurability = process.argv.includes('--broken-durability');
const denseMobs = process.argv.includes('--dense-mobs');
const mobMode=process.argv.find(arg=>arg.startsWith('--mob-mode='))?.slice(11)||'';
if(!['','bad-name','broken','non-finite'].includes(mobMode))throw Error('Unknown mob fixture mode');
const environmentMode=process.argv.find(arg=>arg.startsWith('--environment-mode='))?.slice(19)||'';
if(!['','bad-name','bad-light','non-finite','broken','modded','shadowed','world-changed','player-changed','missing-biome'].includes(environmentMode))throw Error('Unknown environment fixture mode');
const effectsMode=process.argv.find(arg=>arg.startsWith('--effects-mode='))?.slice(15)||'';
if(!['','dense','huge','bad-name','negative','duplicate','null-entry','broken'].includes(effectsMode))throw Error('Unknown effects fixture mode');
const paused=process.argv.includes('--paused'),singleplayer=process.argv.includes('--singleplayer'),night=process.argv.includes('--night');
const difficulty=Number(process.argv.find(arg=>arg.startsWith('--difficulty='))?.slice(13)||2);
if(!Number.isInteger(difficulty)||difficulty<0||difficulty>4)throw Error('Unknown difficulty fixture value');
const targetMode=process.argv.find(arg=>arg.startsWith('--target-mode='))?.slice(14)||'';
if(!['','none','block','miss','null-entity','dead','other-world','player','entity','self','shadowed','bad-name','non-finite','broken','bad-bounds','missing-vector','non-finite-vector'].includes(targetMode))throw Error('Unknown target fixture mode');
const entityReadMode=process.argv.find(arg=>arg.startsWith('--entity-read-mode='))?.slice(19)||'';
if(entityReadMode&&!/^(alive|bounds|id|name|registry)-(player|world|target|entity|kind|entityworld|fails)$/.test(entityReadMode))throw Error('Unknown entity read mode');
const missingHud=process.argv.includes('--missing-hud');
const containerMode=process.argv.find(arg=>arg.startsWith('--container-mode='))?.slice(17)||'';
if(!['','shadowed','dense','huge','empty','null-container','negative-window','negative-slot','negative-count','duplicate','null-slot','broken','bad-name'].includes(containerMode))throw Error('Unknown container fixture mode');
const errorMode=process.argv.find(arg=>arg.startsWith('--error-mode='))?.slice(13)||'';
if(!['','chain','long-chain','cycle','bad-cause'].includes(errorMode))throw Error('Unknown error fixture mode');
const worldSnapshot=process.argv.includes('--world-snapshot');
const players=process.argv.includes('--players');
const playerMode=process.argv.find(arg=>arg.startsWith('--player-mode='))?.slice(14)||'';
if(!['','dense','empty','stale','broken','bad-name','non-finite','null-uuid'].includes(playerMode))throw Error('Unknown player fixture mode');
const mouse=process.argv.includes('--mouse'),heldMouse=process.argv.includes('--held-mouse'),brokenMouse=process.argv.includes('--broken-mouse');
const fullscreen=process.argv.includes('--fullscreen');
const windowMode=process.argv.find(a=>a.startsWith('--window-mode='))?.slice(14)||'';
if(!['','negative','huge'].includes(windowMode))throw Error('Unknown window fixture mode');
const targetChecks=process.argv.includes('--target-snapshot');
const targetReadMode=process.argv.find(a=>a.startsWith('--target-read-mode='))?.slice(19)||'';
if(!['','world-changed','player-changed','position-world-changed','position-player-changed','missing-position','bad-kind','missing-vector','non-finite-vector','missing-face','face-north'].includes(targetReadMode))throw Error('Unknown target read fixture mode');
const blockProperties=process.argv.includes('--block-properties')||process.argv.includes('--blocks');
const propertyMode=process.argv.find(a=>a.startsWith('--property-mode='))?.slice(16)||'';
if(!['','modded','empty','dense','huge','broken','null-map','bad-key','null-value','bad-value','duplicate','empty-name','control-name','unicode-name','huge-name','empty-value','control-value','unicode-value','huge-value','world-changed','player-changed'].includes(propertyMode))throw Error('Unknown block property fixture mode');
const setRotation=process.argv.includes('--set-rotation');
const rotationMode=process.argv.find(a=>a.startsWith('--rotation-mode='))?.slice(16)||'';
if(!['','broken'].includes(rotationMode))throw Error('Unknown rotation fixture mode');
const dropItem=process.argv.includes('--drop-item');
const attackEntity=process.argv.includes('--attack-entity');
const preciseInteraction=process.argv.includes('--precise-interaction');
if(process.argv.includes('--precise-nice-name')&&profile!=='named')throw Error('The alternate precise name is a named-profile fixture');
const moreActions=process.argv.includes('--more-actions')||attackEntity||dropItem||preciseInteraction||scriptScenarios;
const moreMode=process.argv.find(a=>a.startsWith('--more-mode='))?.slice(12)||'';
if(!['','broken','declined','slot-changed','item-changed','target-changed','entity-changed','screen-changed','far','edge','extended','no-controller','swing-world-changed','swing-target-changed','swing-screen-changed','zero-count','negative-count','one-count','at-handled','at-broken','at-world-changed','at-player-changed','at-target-changed','at-entity-changed','at-hit-changed','at-held-changed','at-slot-changed','at-screen-changed','at-controller-changed','hit-changed','bad-hit','missing-hit'].includes(moreMode))throw Error('Unknown more interaction fixture mode');
const typeMode=process.argv.find(a=>a.startsWith('--type-mode='))?.slice(12)||'';
if(!['','modded','unregistered','broken','bad-name'].includes(typeMode))throw Error('Unknown registry type fixture mode');
const guiType=process.argv.includes('--gui-type');
const guiTypeMode=process.argv.find(a=>a.startsWith('--gui-type-mode='))?.slice(16)||'';
if(!['','changed','closed','resized','text-changed','text-closes','text-resized','text-fails','key-closes','ignored'].includes(guiTypeMode))throw Error('Unknown GUI typing fixture mode');
const guiClick=process.argv.includes('--gui-click');
const guiClickMode=process.argv.find(a=>a.startsWith('--gui-click-mode='))?.slice(17)||'';
if(!['','changed','closed','resized','press-changed','press-closes','press-fails','release-fails','both-fail'].includes(guiClickMode))throw Error('Unknown GUI click fixture mode');
const screenButtons=process.argv.includes('--screen-buttons');
const buttonMode=process.argv.find(a=>a.startsWith('--button-mode='))?.slice(14)||'';
if(!['','empty','dense','huge','null-list','null-entry','bad-entry','shadowed','duplicate-id','unicode-label','huge-label','empty-label','bad-bounds','huge-bounds','list-changed','screen-changed'].includes(buttonMode))throw Error('Unknown GUI button fixture mode');
const screenInfo=process.argv.includes('--screen-info');
const screenMode=process.argv.find(a=>a.startsWith('--screen-mode='))?.slice(14)||'';
if(!['','zero','negative','negative-height','huge','huge-height','shadowed'].includes(screenMode))throw Error('Unknown screen fixture mode');
const clientChecks=process.argv.includes('--client-checks');
const tileList=process.argv.includes('--block-entities');
const tileListMode=process.argv.find(a=>a.startsWith('--tile-list-mode='))?.slice(17)||'';
if(!['','empty','dense','huge','stale','bad-entry','broken'].includes(tileListMode))throw Error('Unknown loaded block entity fixture mode');
const tileMode=process.argv.find(a=>a.startsWith('--tile-mode='))?.slice(12)||'';
if(!['','none','modded','shadowed','unregistered','invalid','wrong-world','null-world','wrong-position','null-position','bad-id','empty-id','control-id','unicode-id','long-id','broken-map','broken','broken-write','replaced','invalidated','moved','world-changed','player-changed'].includes(tileMode))throw Error('Unknown block entity fixture mode');
const projectionMode=process.argv.find(a=>a.startsWith('--projection-mode='))?.slice(18)||'';
if(!['','viewport','zero','buffer','matrix','camera','missing-manager'].includes(projectionMode))throw Error('Unknown camera projection fixture mode');
const playerChecks=process.argv.includes('--player-checks');
const localPlayerMode=process.argv.find(a=>a.startsWith('--local-player-mode='))?.slice(20)||'';
if(!['','non-finite','no-food','no-uuid','no-capabilities'].includes(localPlayerMode))throw Error('Unknown local player fixture mode');
const snapshotChecks=process.argv.includes('--snapshot-checks');
const snapshotMode=process.argv.find(a=>a.startsWith('--snapshot-mode='))?.slice(16)||'';
if(!['','main-length','armor-length','selected','empty'].includes(snapshotMode))throw Error('Unknown inventory snapshot fixture mode');
const interactions=process.argv.includes('--interactions');
const interactionMode=process.argv.find(a=>a.startsWith('--interaction-mode='))?.slice(19)||'';
if(!['','broken','declined','far','non-finite','slot-changed','item-changed','target-changed'].includes(interactionMode))throw Error('Unknown interaction fixture mode');
const playerActions=process.argv.includes('--player-actions');
const actionMode=process.argv.find(a=>a.startsWith('--action-mode='))?.slice(14)||'';
if(!['','broken'].includes(actionMode))throw Error('Unknown player action fixture mode');
const containerClicks=process.argv.includes('--container-clicks');
const containerClose=process.argv.includes('--container-close');
const closeMode=process.argv.find(a=>a.startsWith('--close-mode='))?.slice(13)||'';
if(!['','broken','no-screen','other-screen','wrong-container','shadowed','screen-changed','container-changed','window-changed','cursor-changed'].includes(closeMode))throw Error('Unknown container close fixture mode');
const clickMode=process.argv.find(a=>a.startsWith('--click-mode='))?.slice(13)||'';
if(!['','container-changed','window-changed','inconsistent','no-controller','broken'].includes(clickMode))throw Error('Unknown container click fixture mode');
const nbtMode=process.argv.find(a=>a.startsWith('--nbt-mode='))?.slice(11)||'';
if(!['','full','empty','cycle','depth','huge-array','huge-list','huge-compound','huge-keys','huge-string','large-text','bad-unicode','missing','unknown','broken','bad-root'].includes(nbtMode))throw Error('Unknown NBT fixture mode');
const itemMode=process.argv.find(a=>a.startsWith('--item-mode='))?.slice(12)||'';
if(!['','modded','negative','bad-name','unregistered','broken'].includes(itemMode))throw Error('Unknown item registry fixture mode');
const cursorMode=process.argv.find(a=>a.startsWith('--cursor-mode='))?.slice(14)||'';
if(!['','item','stack','broken','bad-name','negative-count','bad-durability','no-inventory'].includes(cursorMode))throw Error('Unknown cursor fixture mode');
const heldKeys=process.argv.includes('--held-keys');
const inputMode=process.argv.find(arg=>arg.startsWith('--input-mode='))?.slice(13)||'';
if(!['','index-error','down-error'].includes(inputMode))throw Error('Unknown input fixture mode');
const stallTasks = process.argv.includes('--stall-tasks');
const changedPlayer = process.argv.includes('--changed-player');
const brokenState = process.argv.includes('--broken-state');
const managed=process.argv.includes('--managed'),noKeyFocus=process.argv.includes('--no-key-focus'),keyScreen=process.argv.includes('--key-screen');
const screenEvents=process.argv.includes('--screen-events');
const transitions=process.argv.includes('--transitions')||screenEvents;
const nameMode = process.argv.find(arg => arg.startsWith('--name='))?.slice(7) || '';
if (!['','long','invalid','huge','empty'].includes(nameMode)) throw Error('Unknown name fixture');
const brokenDetails = brokenItem || nameMode === 'invalid' || nameMode === 'huge';
const worldMode = process.argv.find(arg => arg.startsWith('--world='))?.slice(8) || '';
if (!['','unloaded','broken','changed','miss','entity','bad-name','bad-meta','long-error'].includes(worldMode)) throw Error('Unknown world fixture');
const java = spawn(path.join(javaHome, 'javaw.exe'), [...(fontChecks&&!missingGame?['-Dcatfood.fixture.fonts=true','-Dcatfood.fixture.fontClass='+(profile==='lunar'?'FontFixture':profile==='oneclient'?'net.minecraft.unmapped.FontFixture':'catfood.fixture.FontFixture')]:[]),...(lwjglNatives?['-Dorg.lwjgl.librarypath='+lwjglNatives]:[]),...(iconChecks&&!missingGame?['-Dcatfood.fixture.icons=true','-Dcatfood.fixture.iconClass='+(profile==='lunar'?'IconFixture':profile==='oneclient'?'net.minecraft.unmapped.IconFixture':'catfood.fixture.IconFixture')]:[]),...(raycastChecks&&!missingGame?['-Dcatfood.fixture.raycast=true','-Dcatfood.fixture.raycastClass='+(profile==='lunar'?'RaycastFixture':profile==='oneclient'?'net.minecraft.unmapped.RaycastFixture':'catfood.fixture.RaycastFixture')]:[]),...(displayChecks&&!missingGame?['-Dcatfood.fixture.display=true','-Dcatfood.fixture.displayClass='+(profile==='lunar'?'DisplayFixture':profile==='oneclient'?'net.minecraft.unmapped.DisplayFixture':'catfood.fixture.DisplayFixture')]:[]),...(playerEventChecks?['-Dcatfood.fixture.playerEvents=true','-Dcatfood.fixture.playerEventClass='+(profile==='lunar'?'PlayerEventsFixture':profile==='oneclient'?'net.minecraft.unmapped.PlayerEventsFixture':'catfood.fixture.PlayerEventsFixture')]:[]),...(recipeChecks?['-Dcatfood.fixture.recipes=true','-Dcatfood.fixture.recipeClass='+(profile==='lunar'?'RecipeFixture':profile==='oneclient'?'net.minecraft.unmapped.RecipeFixture':'catfood.fixture.RecipeFixture')]:[]),...(connectionChecks?['-Dcatfood.fixture.connection=true','-Dcatfood.fixture.connectionClass='+(profile==='lunar'?'ConnectionFixture':profile==='oneclient'?'net.minecraft.unmapped.ConnectionFixture':'catfood.fixture.ConnectionFixture')]:[]),...(scoreboardChecks?['-Dcatfood.fixture.scoreboard=true','-Dcatfood.fixture.boardClass='+(profile==='lunar'?'BoardFixture':profile==='oneclient'?'net.minecraft.unmapped.BoardFixture':'catfood.fixture.BoardFixture')]:[]),...(inputApi?['-Dcatfood.fixture.inputApi=true','-Dcatfood.fixture.inputClass='+(profile==='lunar'?'InputFixture':profile==='oneclient'?'net.minecraft.unmapped.InputFixture':'catfood.fixture.InputFixture')]:[]),...(resourceChecks?['-Dcatfood.fixture.resources=true','-Dcatfood.fixture.resourceClass='+(profile==='lunar'?'ResourceFixture':profile==='oneclient'?'net.minecraft.unmapped.ResourceFixture':'catfood.fixture.ResourceFixture')]:[]),...((packetChecks||chatChecks)?['-Dcatfood.fixture.packets=true','-Dcatfood.fixture.packetClass='+(profile==='lunar'?'PacketFixture':'catfood.fixture.PacketFixture')]:[]),...((playerActions||containerClicks||containerClose||interactions||moreActions||setRotation||guiClick||guiType)?['-Dcatfood.fixture.actions=true','-Dcatfood.fixture.gameClass='+(profile==='lunar'?'ave':'net.minecraft.client.Minecraft')]:[]), ...(transitions?['-Dcatfood.fixture.transitions=true','-Dcatfood.fixture.gameClass='+(profile==='lunar'?'ave':'net.minecraft.client.Minecraft')]:[]), ...(process.argv.includes('--reload-timeout')?['-Dcatfood.fixture.hangHealth=true']:[]), `-Dcatfood.fixture.menu=${menu}`, `-Dcatfood.fixture.emptyHand=${emptyHand}`, `-Dcatfood.fixture.brokenItem=${brokenItem}`, `-Dcatfood.fixture.noWorld=${noWorld}`, `-Dcatfood.fixture.timeOverflow=${timeOverflow}`, `-Dcatfood.fixture.zeroState=${zeroState}`, `-Dcatfood.fixture.flightState=${flightState}`, `-Dcatfood.fixture.brokenDurability=${brokenDurability}`, `-Dcatfood.fixture.denseMobs=${denseMobs}`, `-Dcatfood.fixture.mobMode=${mobMode}`, `-Dcatfood.fixture.environmentMode=${environmentMode}`, `-Dcatfood.fixture.effectsMode=${effectsMode}`, `-Dcatfood.fixture.paused=${paused}`, `-Dcatfood.fixture.singleplayer=${singleplayer}`, `-Dcatfood.fixture.night=${night}`, `-Dcatfood.fixture.difficulty=${difficulty}`, `-Dcatfood.fixture.targetMode=${targetMode}`, `-Dcatfood.fixture.entityReadMode=${entityReadMode}`, `-Dcatfood.fixture.missingHud=${missingHud}`, `-Dcatfood.fixture.containerMode=${containerMode}`, `-Dcatfood.fixture.errorMode=${errorMode}`, `-Dcatfood.fixture.worldSnapshot=${worldSnapshot}`, `-Dcatfood.fixture.players=${players}`, `-Dcatfood.fixture.playerMode=${playerMode}`, `-Dcatfood.fixture.heldMouse=${heldMouse}`, `-Dcatfood.fixture.brokenMouse=${brokenMouse}`, `-Dcatfood.fixture.fullscreen=${fullscreen}`, `-Dcatfood.fixture.windowMode=${windowMode}`, `-Dcatfood.fixture.actionMode=${actionMode}`, `-Dcatfood.fixture.containerActions=${containerClicks}`, `-Dcatfood.fixture.clickMode=${clickMode}`, `-Dcatfood.fixture.cursorMode=${cursorMode}`, `-Dcatfood.fixture.itemMode=${itemMode}`, `-Dcatfood.fixture.nbtMode=${nbtMode}`, `-Dcatfood.fixture.moreActions=${moreActions}`, `-Dcatfood.fixture.scriptScenarios=${scriptScenarios}`, `-Dcatfood.fixture.moreMode=${moreMode}`, `-Dcatfood.fixture.typeMode=${typeMode}`, `-Dcatfood.fixture.playerChecks=${playerChecks}`, `-Dcatfood.fixture.localPlayerMode=${localPlayerMode}`, `-Dcatfood.fixture.snapshotChecks=${snapshotChecks}`, `-Dcatfood.fixture.snapshotMode=${snapshotMode}`, `-Dcatfood.fixture.clientChecks=${clientChecks}`, `-Dcatfood.fixture.screenMode=${screenMode}`, `-Dcatfood.fixture.guiClickMode=${guiClickMode}`, `-Dcatfood.fixture.guiTypeMode=${guiTypeMode}`, `-Dcatfood.fixture.buttonMode=${buttonMode}`, `-Dcatfood.fixture.targetChecks=${targetChecks}`, `-Dcatfood.fixture.targetReadMode=${targetReadMode}`, `-Dcatfood.fixture.blockProperties=${blockProperties}`, `-Dcatfood.fixture.propertyMode=${propertyMode}`, `-Dcatfood.fixture.rotationMode=${rotationMode}`, `-Dcatfood.fixture.tileList=${tileList}`, `-Dcatfood.fixture.tileListMode=${tileListMode}`, `-Dcatfood.fixture.tileMode=${tileMode}`, `-Dcatfood.fixture.projectionMode=${projectionMode}`, `-Dcatfood.fixture.interactionMode=${interactionMode}`, `-Dcatfood.fixture.containerClose=${containerClose}`, `-Dcatfood.fixture.closeMode=${closeMode}`, `-Dcatfood.fixture.heldKeys=${heldKeys}`, `-Dcatfood.fixture.inputMode=${inputMode}`, `-Dcatfood.fixture.stallTasks=${stallTasks}`, `-Dcatfood.fixture.changedPlayer=${changedPlayer}`, `-Dcatfood.fixture.brokenState=${brokenState}`, `-Dcatfood.fixture.nameMode=${nameMode}`, `-Dcatfood.fixture.worldMode=${worldMode}`, `-Dcatfood.fixture.managed=${managed}`, `-Dcatfood.fixture.noKeyFocus=${noKeyFocus}`, `-Dcatfood.fixture.keyScreen=${keyScreen}`, '-cp', fixtureClasspath, 'Host'], { windowsHide: true, stdio: (iconChecks||raycastChecks||displayChecks||playerEventChecks||recipeChecks||connectionChecks||chatChecks||scoreboardChecks||inputApi||resourceChecks||packetChecks||transitions||playerActions||containerClicks||containerClose||interactions||moreActions||setRotation||guiClick||guiType)?['pipe','pipe','ignore']:'ignore' });
async function main() {
    try {
        await new Promise(resolve => setTimeout(resolve, 600));
        const output = execFileSync(mapper, ['--pid', String(java.pid)], { encoding: 'utf8', timeout: 30000 });
        const match = /^CATFOOD_SESSION (\d+) ([0-9a-f]{64})$/m.exec(output);
        if (!match) throw Error('mapper did not return a session: ' + output);
        fs.writeFileSync(path.join(directory, 'game-session.json'), JSON.stringify({ pid: java.pid, key: match[2] }));
        const runtime = createRuntime({ app: { getPath: () => directory, isPackaged: false }, smoke: false });
        let ready = false;
        for(let attempt=0;attempt<20;attempt++){
            try { ready=(await runtime.execute('')).ok;if(ready)break; }catch{}
            await new Promise(resolve=>setTimeout(resolve,100));
        }
        if(!ready)throw Error('Fixture runtime did not become ready');
        const focus=await runtime.execute("assert(mc.window_focused()==false)"); if(!focus.ok)throw Error(focus.output);
        const info=await runtime.describe();
        if(info.apiVersion!==78||info.updateNeeded||!info.functions.includes('mc.saturation'))throw Error('Runtime capability metadata is incorrect');
        const {analyzeLua,completionSymbols}=await import('../../../src/lua-intelligence.mjs');
        const reference=completionSymbols(analyzeLua(''),0);
        const gameReference=reference.find(entry=>entry.label==='mc').symbol;
        const expected=[...gameReference.members.keys()].map(name=>'mc.'+name).sort();
        if(JSON.stringify([...info.functions].sort())!==JSON.stringify(expected))throw Error('Editor and game API function lists differ');
        const libraryChecks=[];
        for(const {symbol} of reference){
            if(symbol.name==='snapshot')continue; // Imported snapshots exist only in the local debugger.
            if(symbol.kind==='module'){
                libraryChecks.push('assert(type('+symbol.name+')=="table")');
                for(const member of symbol.members.values())libraryChecks.push('assert(type('+member.name+')=="'+(member.kind==='function'?'function':member.type)+'","'+member.name+'")');
            }else libraryChecks.push('assert(type('+symbol.name+')=="'+(symbol.kind==='function'?'function':symbol.type)+'","'+symbol.name+'")');
        }
        const libraries=await runtime.execute(libraryChecks.join(';'));
        if(!libraries.ok)throw Error('Advertised runtime library mismatch: '+libraries.output);
        if(process.argv.includes('--profiling')){await require('./profiling-checks.cjs').checkProfiling(runtime,{managed:process.argv.includes('--managed')});return;}
        if(process.argv.includes('--compression')){await require('./compression-checks.cjs').checkCompression(runtime);return;}
        if(process.argv.includes('--data')){await require('./data-checks.cjs').checkData(runtime);return;}
        if(missingGame){
            if(fontChecks){await require('./font-checks.cjs').checkFonts(runtime,null,{missingGame:true});return;}
            if(iconChecks){await require('./icon-checks.cjs').checkIcons(runtime,null,{missingGame:true});return;}
            if(raycastChecks){await require('./raycast-checks.cjs').checkRaycast(runtime,null,{missingGame:true});return;}
            if(displayChecks){await require('./display-checks.cjs').checkDisplay(runtime,null,{missingGame:true});return;}
            const result=await runtime.execute('for _,read in ipairs({mc.recipes,mc.tab_list,mc.server,mc.scoreboard,mc.target_block,mc.target_entity,mc.block_entities,function() return mc.block_entity(0,0,0) end,mc.player,mc.cursor_item,mc.container,mc.players,mc.mobs,mc.inventory_snapshot,function() return mc.project({}) end}) do local ok,err=pcall(read); assert(not ok and type(err)=="string"); assert(2+2==4) end; print("missing game recovered")');
            if(!result.ok||result.output.trim()!=='missing game recovered')throw Error('Missing-game recovery failed: '+result.output);
            console.log('Missing Minecraft class loader reports bounded errors and keeps Lua responsive');return;
        }
        if(process.argv.includes('--network')){await require('./network-checks.cjs').checkNetwork(runtime);return;}
        if(process.argv.includes('--workspace')){await require('./workspace-checks.cjs').checkWorkspace(runtime,directory);return;}
        if(iconChecks||raycastChecks||displayChecks||playerEventChecks||recipeChecks||connectionChecks||packetChecks||resourceChecks||inputApi||scoreboardChecks||chatChecks){
            const command=line=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(output.includes('\n'))finish(null,output.trim());};
                const timer=setTimeout(()=>finish(Error('Game fixture command timed out')),5000);java.stdout.on('data',read);java.stdin.write(line+'\n');
            });
            if(fontChecks)await require('./font-checks.cjs').checkFonts(runtime,command,{menu,missingGame,stallTasks});
            else if(iconChecks)await require('./icon-checks.cjs').checkIcons(runtime,command,{menu,missingGame,stallTasks});
            else if(raycastChecks)await require('./raycast-checks.cjs').checkRaycast(runtime,command,{menu,missingGame,stallTasks});
            else if(displayChecks)await require('./display-checks.cjs').checkDisplay(runtime,command,{menu,missingGame,stallTasks});
            else if(playerEventChecks)await require('./player-event-checks.cjs').checkPlayerEvents(runtime,command,{menu});
            else if(recipeChecks)await require('./recipe-checks.cjs').checkRecipes(runtime,command,{menu,profile});
            else if(connectionChecks)await require('./connection-checks.cjs').checkConnection(runtime,command,{menu});
            else if(chatChecks)await require('./chat-checks.cjs').checkChat(runtime,command,{menu});
            else if(scoreboardChecks)await require('./scoreboard-checks.cjs').checkScoreboard(runtime,command,{menu});
            else if(inputApi)await require('./input-api-checks.cjs').checkInputApi(runtime,command,{menu,profile});
            else if(resourceChecks)await require('./resource-checks.cjs').checkResources(runtime,command,{menu,profile});
            else await require('./packet-checks.cjs').checkPackets(runtime,command,{menu,profile});return;
        }
        if(scriptScenarios){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ \d+$/.test(line)?null:Error('Unexpected attack audit'),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Attack audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('attack\n');
            });
            await require('./script-scenarios-checks.cjs').checkScriptScenarios(runtime,audit,{menu,noWorld,noKeyFocus,keyScreen,moreMode,actionMode,nbtMode});return;
        }
        if(process.argv.includes('--player-snapshot')){await require('./local-player-checks.cjs').checkLocalPlayer(runtime,{menu,stallTasks,changedPlayer,worldMode,zeroState,flightState,emptyHand,playerChecks,localPlayerMode,snapshotMode,brokenItem,cursorMode});return;}
        if(tileList){await require('./block-entities-checks.cjs').checkBlockEntities(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,tileMode,tileListMode});return;}
        if(process.argv.includes('--block-entity')){await require('./block-entity-checks.cjs').checkBlockEntity(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,tileMode,nbtMode});return;}
        if(process.argv.includes('--box-projection')){await require('./box-projection-checks.cjs').checkBoxProjection(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,projectionMode});return;}
        if(process.argv.includes('--projection')){await require('./projection-checks.cjs').checkProjection(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,projectionMode});return;}
        if(process.argv.includes('--inventory-snapshot')){await require('./inventory-snapshot-checks.cjs').checkInventorySnapshot(runtime,{menu,stallTasks,changedPlayer,worldMode,snapshotMode,snapshotChecks,cursorMode,brokenItem,emptyHand});return;}
        if(process.argv.includes('--container-nbt')){await require('./container-nbt-checks.cjs').checkContainerNbt(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,clickMode,containerMode,nbtMode});return;}
        if(process.argv.includes('--type-identifiers')){await require('./type-identity-checks.cjs').checkTypeIdentity(runtime,{menu,noWorld,typeMode});return;}
        if(guiType){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const pieces=output.trim().split(' '),values=pieces.slice(0,4).map(Number);finish(pieces.length===5&&values.every(Number.isInteger)?null:Error('Unexpected GUI typing audit: '+output),{values,text:pieces[4]==='-'?'':Buffer.from(pieces[4]||'','base64').toString('utf8')});};
                const timer=setTimeout(()=>finish(Error('GUI typing audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('gui-type\n');
            });
            await require('./gui-type-checks.cjs').checkGuiType(runtime,audit,{guiTypeMode,screenMode,keyScreen,containerClose,stallTasks,inputMode});return;
        }
        if(guiClick){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const values=output.trim().split(' ').map(Number);finish(values.length===8&&values.every(Number.isInteger)?null:Error('Unexpected GUI audit: '+output),values);};
                const timer=setTimeout(()=>finish(Error('GUI audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('gui\n');
            });
            await require('./gui-click-checks.cjs').checkGuiClick(runtime,audit,{guiClickMode,screenMode,keyScreen,containerClose,stallTasks});return;
        }
        if(screenButtons){await require('./screen-buttons-checks.cjs').checkScreenButtons(runtime,{buttonMode,keyScreen,containerClose,screenMode,stallTasks,menu});return;}
        if(screenInfo){await require('./screen-info-checks.cjs').checkScreenInfo(runtime,{screenMode,keyScreen,containerClose,closeMode,stallTasks});return;}
        if(targetChecks){await require('./target-snapshot-checks.cjs').checkTargetSnapshot(runtime,{targetReadMode,menu,noWorld,worldMode});return;}
        if(process.argv.includes('--blocks')){await require('./blocks-checks.cjs').checkBlocks(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,propertyMode,typeMode});return;}
        if(blockProperties){await require('./block-properties-checks.cjs').checkBlockProperties(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,propertyMode});return;}
        if(setRotation){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const values=output.trim().split(' ').map(Number);finish(values.length===5&&values.every(Number.isFinite)?null:Error('Unexpected rotation audit: '+output),values);};
                const timer=setTimeout(()=>finish(Error('Rotation audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('rotation\n');
            });
            await require('./rotation-checks.cjs').checkRotation(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,rotationMode});return;
        }
        if(preciseInteraction){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ \d+$/.test(line)?null:Error('Unexpected precise audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Precise interaction audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('precise\n');
            });
            await require('./precise-interaction-checks.cjs').checkPrecise(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode});return;
        }
        if(dropItem){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ \d+ [01]$/.test(line)?null:Error('Unexpected drop audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Drop audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('drop\n');
            });
            await require('./drop-checks.cjs').checkDrop(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,emptyHand,snapshotMode});return;
        }
        if(attackEntity){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ \d+$/.test(line)?null:Error('Unexpected attack audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Attack audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('attack\n');
            });
            await require('./attack-checks.cjs').checkAttack(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode,actionMode});return;
        }
        if(moreActions){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ \d+ \d+$/.test(line)?null:Error('Unexpected more-action audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('More-action audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('more\n');
            });
            await require('./more-action-checks.cjs').checkMoreActions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,moreMode,keyScreen,targetMode});return;
        }
        if(process.argv.includes('--item-nbt')){await require('./item-nbt-checks.cjs').checkItemNbt(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,nbtMode,emptyHand,cursorMode});return;}
        if(process.argv.includes('--drawing')){await require('./drawing-checks.cjs').checkDrawing(runtime,{menu});return;}
        if(screenEvents){
            const transition=mode=>new Promise((resolve,reject)=>{
                let output='';const read=chunk=>{output+=chunk.toString();if(output.includes('\n')){clearTimeout(timer);java.stdout.off('data',read);output.trim()==='WORLD '+mode?resolve():reject(Error(output));}};
                const timer=setTimeout(()=>{java.stdout.off('data',read);reject(Error('Transition timeout'));},3000);java.stdout.on('data',read);java.stdin.write(mode+'\n');
            });
            await require('./screen-event-checks.cjs').checkScreenEvents(runtime,transition,{menu,keyScreen,stallTasks});return;
        }
        if(process.argv.includes('--item-identity')){await require('./item-identity-checks.cjs').checkItemIdentity(runtime,{menu,noWorld,itemMode});return;}
        if(process.argv.includes('--cursor')){await require('./cursor-checks.cjs').checkCursor(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,cursorMode});return;}
        if(interactions){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ -?\d+$/.test(line)?null:Error('Unexpected interaction audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Interaction audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('interactions\n');
            });
            await require('./interaction-checks.cjs').checkInteractions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,interactionMode,emptyHand,keyScreen,targetMode});return;
        }
        if(containerClose){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+ -?\d+$/.test(line)?null:Error('Unexpected close audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Close audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('close\n');
            });
            await require('./container-close-checks.cjs').checkContainerClose(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,closeMode,cursorMode,containerMode,zeroState});return;
        }
        if(containerClicks){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const line=output.trim();finish(/^\d+(?: -?\d+){4}$/.test(line)?null:Error('Unexpected click audit: '+output),line.split(' ').map(Number));};
                const timer=setTimeout(()=>finish(Error('Click audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('container\n');
            });
            await require('./container-click-checks.cjs').checkContainerClicks(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,clickMode,containerMode,zeroState});return;
        }
        if(playerActions){
            const audit=()=>new Promise((resolve,reject)=>{
                let output='';const finish=(error,value)=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve(value);};
                const read=chunk=>{output+=chunk.toString('utf8');if(!output.includes('\n'))return;const match=/^(\d+) (\d+) (true|false)$/.exec(output.trim());finish(match?null:Error('Unexpected action audit: '+output),match?[Number(match[1]),Number(match[2]),match[3]==='true']:null);};
                const timer=setTimeout(()=>finish(Error('Action audit timed out')),3000);java.stdout.on('data',read);java.stdin.write('actions\n');
            });
            await require('./player-action-checks.cjs').checkPlayerActions(runtime,audit,{menu,noWorld,stallTasks,changedPlayer,worldMode,actionMode,zeroState});return;
        }
        if(process.argv.includes('--client-info')){await require('./client-info-checks.cjs').checkClientInfo(runtime,{menu,zeroState,brokenState,fullscreen,windowMode,noKeyFocus,keyScreen,paused,singleplayer,stallTasks,clientChecks});return;}
        if(mouse){await require('./mouse-checks.cjs').checkMouse(runtime,{menu,noKeyFocus,keyScreen,heldMouse,brokenMouse,managed,inputMode,noWorld});return;}
        if(players){await require('./player-snapshot-checks.cjs').checkPlayerSnapshots(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,playerMode});return;}
        if(worldSnapshot){await require('./world-snapshot-checks.cjs').checkWorldSnapshot(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,brokenState,timeOverflow,night,difficulty});return;}
        if(process.argv.includes('--errors')){await require('./java-error-checks.cjs').checkJavaErrors(runtime,{errorMode});return;}
        if(process.argv.includes('--container')){await require('./container-checks.cjs').checkContainer(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,containerMode});return;}
        if(process.argv.includes('--hud')){await require('./hud-checks.cjs').checkHud(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,missingHud});return;}
        if(process.argv.includes('--entity-target')){await require('./entity-target-checks.cjs').checkEntityTarget(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,targetMode,entityReadMode});return;}
        if(process.argv.includes('--world-state')){await require('./world-state-checks.cjs').checkWorldState(runtime,{menu,noWorld,zeroState,paused,singleplayer,night,difficulty,brokenState});return;}
        if(process.argv.includes('--effects')){await require('./effects-checks.cjs').checkEffects(runtime,{menu,noWorld,zeroState,stallTasks,changedPlayer,worldMode,effectsMode});return;}
        if(process.argv.includes('--input')){await require('./input-checks.cjs').checkInput(runtime,{menu,noKeyFocus,keyScreen,heldKeys,inputMode});return;}
        if(process.argv.includes('--environment')){await require('./environment-checks.cjs').checkEnvironment(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,environmentMode,zeroState});return;}
        if(process.argv.includes('--mobs')){await require('./mob-snapshot-checks.cjs').checkMobSnapshots(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,denseMobs,mobMode});return;}
        if(process.argv.includes('--esp')){await require('./mob-esp-checks.cjs').checkMobEsp(runtime,{menu,noWorld,stallTasks,changedPlayer,worldMode,denseMobs});return;}
        if(brokenDurability){
            const result=await runtime.execute('for i=1,50 do for _,fn in ipairs({function() return mc.held_item() end,function() return mc.inventory_slot(35) end,function() return mc.armor_slot(0) end}) do local ok,err=pcall(fn); assert(not ok and err:find("held-item details",1,true)); assert(mc.health()==18.5) end end; assert(mc.inventory_slot(1)==nil and mc.armor_slot(1)==nil)');
            if(!result.ok)throw Error('Durability exception recovery failed: '+result.output);
            return;
        }
        if(transitions){
            const transition=mode=>new Promise((resolve,reject)=>{
                let output='';const finish=error=>{clearTimeout(timer);java.stdout.off('data',read);error?reject(error):resolve();};
                const read=chunk=>{output+=chunk.toString('utf8');if(output.includes('\n'))finish(output.trim()==='WORLD '+mode?null:Error('Unexpected transition reply'));};
                const timer=setTimeout(()=>finish(Error('Fixture transition timed out')),3000);java.stdout.on('data',read);java.stdin.write(mode+'\n');
            });
            await require('./world-event-checks.cjs').checkWorldEvents(runtime,transition);return;
        }
        if(process.argv.includes('--reload-timeout')){await require('./reload-checks.cjs').checkReloadTimeout(runtime,{mapper,pid:java.pid,directory});return;}
        if(process.argv.includes('--reload')){await require('./reload-checks.cjs').checkReload(runtime,{mapper,pid:java.pid,directory});return;}
        if(managed){await require('./managed-checks.cjs').checkManaged(runtime,{menu,noKeyFocus,keyScreen,stallTasks,createSibling:()=>createRuntime({app:{getPath:()=>directory,isPackaged:false}}),exitGame:()=>new Promise(resolve=>{java.once('exit',resolve);java.kill();})});return;}
        if (nameMode === 'invalid' || nameMode === 'huge') {
            const expected = nameMode === 'huge' ? 'memory' : 'held-item details';
            const result = await runtime.execute('local ok,err=pcall(mc.held_item); assert(not ok and err:find("'+expected+'",1,true)); assert(mc.health()==18.5)');
            if (!result.ok) throw Error('Name conversion failure and recovery: '+result.output);
        }
        if (process.argv.includes('--runtime')) {
            await checkRuntime(runtime);
            await checkUtf8(runtime);
            for (const example of ['player-status.lua', 'inventory-summary.lua', 'runtime-info.lua', 'player-view.lua', 'hotbar.lua', 'target-block.lua','equipment-status.lua','item-use-status.lua','environment-status.lua','potion-status.lua','world-status.lua','target-entity.lua','container-status.lua','world-snapshot.lua','player-radar.lua','client-status.lua','cursor-status.lua','block-entity.lua']) {
                const result = await runtime.execute(fs.readFileSync(path.join(root, 'examples', example), 'utf8'));
                if (!result.ok) throw Error('Example failed (' + example + '): ' + result.output);
            }
        }
        if (process.argv.includes('--json')) await checkJson(runtime);
        await checkStatus(runtime, { menu, zeroState, brokenState, flightState, brokenItem: brokenDetails, unavailablePlayer: stallTasks||changedPlayer||worldMode==='changed' });
        if(!brokenState){
            const worldState=await runtime.execute(menu||noWorld
                ? 'assert(mc.world_total_time()==nil and mc.raining()==nil and mc.thundering()==nil)'
                : timeOverflow
                    ? 'local ok,err=pcall(mc.world_total_time); assert(not ok and err:find("exact integer range")); assert(mc.raining()==true and mc.thundering()==false)'
                    : `assert(mc.world_total_time()==8589934592); assert(mc.raining()==${zeroState?'false':'true'} and mc.thundering()==false)`);
            if(!worldState.ok)throw Error('World status reads failed: '+worldState.output);
        }
        await checkActions(runtime, { menu, stallTasks, changedPlayer });
        await checkWorld(runtime, { menu, noWorld, stallTasks, changedPlayer, worldMode });
        const inventoryUnavailable=stallTasks||changedPlayer||worldMode==='changed';
        const slots=await runtime.execute(menu
            ? 'assert(mc.inventory_slot(0)==nil); assert(mc.inventory()==nil); assert(mc.player()==nil)'
            : brokenDetails ? 'local ok=pcall(mc.inventory_slot,0); assert(not ok); assert(mc.selected_slot()==0)'
            : inventoryUnavailable ? 'assert(mc.inventory_slot(0).count==32 and mc.inventory_slot(35).damage==7 and mc.inventory_slot(1)==nil); local ok,err=pcall(mc.inventory); assert(not ok and type(err)=="string"); assert(mc.health()==18.5)'
            : 'assert(mc.inventory_slot(0).count==32); assert(mc.inventory_slot(35).damage==7); assert(mc.inventory_slot(1)==nil); local items=mc.inventory(); assert(#items==2 and items[1].slot==0 and items[2].slot==35)');
        if(!slots.ok)throw Error('Inventory slot reads failed: '+slots.output);
        const details=await runtime.execute(menu
            ? 'assert(mc.armor_slot(0)==nil and mc.armor_slot(3)==nil)'
            : brokenDetails
                ? 'local ok=pcall(mc.armor_slot,0); assert(not ok); assert(mc.health()==18.5)'
                : 'local held=mc.held_item(); if held then assert(held.max_stack==64 and held.max_damage==0 and held.damageable==false and held.durability==nil) end; local tool=mc.inventory_slot(35); assert(tool.max_stack==1 and tool.max_damage==250 and tool.damageable==true and tool.durability==243); local boots=mc.armor_slot(0); assert(boots.durability==243 and boots.count==1); assert(mc.armor_slot(1)==nil and mc.armor_slot(2).durability==0 and mc.armor_slot(3).damageable==false); '+(inventoryUnavailable?'local ok,err=pcall(mc.inventory); assert(not ok and type(err)=="string")':'local items=mc.inventory(); assert(items[2].durability==243)'));
        if(!details.ok)throw Error('Item durability and armor reads failed: '+details.output);
        const armorBounds=await runtime.execute('for _,slot in ipairs({-1,4,0.5,math.huge,0/0}) do local ok=pcall(mc.armor_slot,slot); assert(not ok) end');
        if(!armorBounds.ok)throw Error('Armor slot bounds failed: '+armorBounds.output);
        const bounds=await runtime.execute('for _,slot in ipairs({-1,36,0.5,math.huge,0/0}) do local ok=pcall(mc.inventory_slot,slot); assert(not ok) end');
        if(!bounds.ok)throw Error('Inventory bounds failed: '+bounds.output);
        const result = await runtime.execute('print("hello from Catfood", 42)');
        if (!result.ok || !result.output.includes('hello from Catfood\t42')) throw Error('unexpected Lua output: ' + JSON.stringify(result));
        const error = await runtime.execute('error("expected failure")');
        if (error.ok || !error.output.includes('expected failure')) throw Error('Lua error did not round-trip: ' + JSON.stringify(error));
        const worldInfo = await runtime.execute(menu
            ? 'assert(mc.dimension()==nil); assert(mc.world_time()==nil); assert(mc.fps()==0)'
            : noWorld ? 'assert(mc.dimension()==-1); assert(mc.world_time()==nil); assert(mc.fps()==144)'
            : timeOverflow ? 'local ok,err=pcall(mc.world_time); assert(not ok and err:find("exact integer range")); assert(mc.fps()==144)'
            : 'assert(mc.dimension()==-1); assert(mc.world_time()==4294973296); assert(mc.fps()==144)');
        if (!worldInfo.ok) throw Error('World context failed: ' + JSON.stringify(worldInfo));
        const playerState = await runtime.execute(menu
            ? 'assert(mc.sprinting()==nil); assert(mc.sneaking()==nil); assert(mc.armor()==nil); assert(mc.experience()==nil)'
            : zeroState ? 'assert(mc.sprinting()==false); assert(mc.sneaking()==true); assert(mc.armor()==0); local xp=mc.experience(); assert(xp.level==0 and xp.total==0 and xp.progress==0)'
            : 'assert(mc.sprinting()==true); assert(mc.sneaking()==false); assert(mc.armor()==15); local xp=mc.experience(); assert(xp.level==12 and xp.total==240 and xp.progress==0.375)');
        if (!playerState.ok) throw Error('Player state failed: ' + JSON.stringify(playerState));
        if (menu) {
            const inventory = await runtime.execute('assert(mc.selected_slot()==nil); assert(mc.held_item()==nil)');
            if (!inventory.ok) throw Error('Menu inventory failed: ' + JSON.stringify(inventory));
            const absent = await runtime.execute('assert(mc.in_world()==false); assert(mc.player_name()==nil); assert(mc.position()==nil); assert(mc.health()==nil); assert(mc.rotation()==nil); assert(mc.velocity()==nil); assert(mc.on_ground()==nil); assert(mc.food_level()==nil); local ok=pcall(mc.chat,"test"); assert(not ok); print("menu API passed")');
            if (!absent.ok || absent.output.trim() !== 'menu API passed') throw Error('Menu API failed: ' + JSON.stringify(absent));
            console.log('No-player game API checks passed');
            return;
        }
        if(changedPlayer){
            const rejected=await runtime.execute('local ok=pcall(mc.chat,"hello from Catfood"); assert(not ok); assert(mc.health()==18.5)');
            if(!rejected.ok)throw Error('Changed-player task was not rejected: '+rejected.output);
            console.log('Changed-player action rejection and recovery passed');return;
        }
        if(stallTasks){
            const timeout=await runtime.execute('local ok,err=pcall(mc.chat,"hello from Catfood"); assert(not ok and err:find("timed out")); assert(mc.health()==18.5)');
            if(!timeout.ok)throw Error('Chat timeout recovery failed: '+timeout.output);
            console.log('Stalled Minecraft task timeout and recovery passed');return;
        }
        const world = await runtime.execute('print(mc.in_world(), mc.player_name()); mc.chat("hello from Catfood"); mc.chat("unicode 🐈")');
        if (!world.ok || world.output.trim() !== 'true\tOneClientFixture') throw Error('OneClient mappings failed: ' + JSON.stringify(world));
        const player = await runtime.execute('local p=mc.position(); assert(p.x==12.5 and p.y==64 and p.z==-7.25); assert(mc.health()==18.5); print("player API passed")');
        if (!player.ok || player.output.trim() !== 'player API passed') throw Error('Player API failed: ' + JSON.stringify(player));
        const status = await runtime.execute('local r=mc.rotation(); assert(r.yaw==-90.5 and r.pitch==22.25); local v=mc.velocity(); assert(v.x==0.125 and v.y==-0.25 and v.z==0.5); assert(mc.on_ground()==false); assert(mc.food_level()==17); print("extended API passed")');
        if (!status.ok || status.output.trim() !== 'extended API passed') throw Error('Extended API failed: ' + JSON.stringify(status));
        const inventory = await runtime.execute(brokenDetails
            ? 'local ok=pcall(mc.held_item); assert(not ok); assert(mc.selected_slot()==0); assert(mc.health()==18.5)'
            : emptyHand ? 'assert(mc.selected_slot()==0); assert(mc.held_item()==nil)'
            : 'assert(mc.selected_slot()==0); local item=mc.held_item(); assert(item.name=='+(nameMode==='long'?'string.rep("a",127).."🐈"..string.rep("b",128)..string.char(0).."🐈"':nameMode==='empty'?'""':'"Test 🐈"')+'); assert(item.count==32 and item.damage==7); assert(json.decode(json.encode(item)).name==item.name)');
        if (!inventory.ok) throw Error('Inventory API failed: ' + JSON.stringify(inventory));
        console.log('Mapper, embedded DLL, LuaJIT, '+profile+' mappings, and pipe protocol passed');
    } finally {
        if(java.exitCode===null&&java.signalCode===null)await new Promise(resolve=>{java.once('close',resolve);java.kill();});
        if (fs.realpathSync(directory).startsWith(fs.realpathSync(os.tmpdir()) + path.sep))
            fs.rmSync(directory, { recursive: true, force: true, maxRetries:20, retryDelay:50 });
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
