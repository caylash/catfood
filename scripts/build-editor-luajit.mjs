import { cpSync, existsSync, mkdirSync, mkdtempSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

if (process.platform !== 'win32') throw Error('The standalone LuaJIT build requires Windows');
const project = path.resolve(import.meta.dirname, '..');
const output = path.join(project, 'output', 'standalone-luajit');
mkdirSync(output, { recursive: true });
const stage = mkdtempSync(path.join(output, 'build-'));
cpSync(path.join(project, 'native/payload/third_party/LuaJIT'), stage, { recursive: true });

const installer = path.join(
    process.env['ProgramFiles(x86)'],
    'Microsoft Visual Studio',
    'Installer',
    'vswhere.exe',
);
const visualStudio = execFileSync(
    installer,
    [
        '-latest',
        '-products',
        '*',
        '-requires',
        'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
        '-property',
        'installationPath',
    ],
    { encoding: 'utf8' },
).trim();
if (!visualStudio)
    throw Error('Install Visual Studio with the Desktop development with C++ workload');
const developerCommand = path.join(visualStudio, 'Common7', 'Tools', 'VsDevCmd.bat');
const source = path.join(stage, 'src');
execFileSync(
    process.env.ComSpec || 'cmd.exe',
    ['/d', '/s', '/c', `"call "${developerCommand}" -arch=x64 && call msvcbuild.bat static"`],
    { cwd: source, stdio: 'inherit', windowsHide: true, windowsVerbatimArguments: true },
);
const executable = path.join(source, 'luajit.exe');
if (!existsSync(executable)) throw Error('LuaJIT build did not produce luajit.exe');
execFileSync(executable, ['-v'], { stdio: 'inherit' });
copyFileSync(executable, path.join(output, 'luajit.exe'));
console.log('Standalone LuaJIT worker: output/standalone-luajit/luajit.exe');
