// Builds native/helper.c into out/popout-helper.exe. Needs clang and binutils (ld), as in any Debian or Ubuntu; no Windows files.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const from = path.join(root, 'native', 'helper.c');
const out = path.join(root, 'out');
export const helper = path.join(out, 'popout-helper.exe');

const USER = /^(EnumWindows|GetClassNameW|GetWindow\w*|IsWindow\w*|IsIconic|GetDpiForWindow|SetWindowPos|SetProcessDpiAwarenessContext|SetWinEventHook|SetTimer|GetMessageW|DispatchMessageW|Post\w+|SendInput|\w+ForegroundWindow)$/;

/** The list of Windows functions the program uses, in the form Windows reads: normally a Windows linker's import libraries do this. */
function imports(names) {
  const dlls = [['KERNEL32.dll', names.filter((n) => !USER.test(n))], ['USER32.dll', names.filter((n) => USER.test(n))]];
  const s = (n) => `.section .idata$${n},"dw"\n`;
  let text = '';
  dlls.forEach(([dll, list], i) => {
    text += `${s(2)}.rva list${i}\n.long 0, 0\n.rva dll${i}\n.rva at${i}\n`;
    text += `${s(4)}.balign 8\nlist${i}:\n${list.map((n) => `.rva n_${n}\n.long 0\n`).join('')}.quad 0\n`;
    text += `${s(5)}.balign 8\nat${i}:\n${list.map((n) => `.globl __imp_${n}\n__imp_${n}:\n.rva n_${n}\n.long 0\n`).join('')}.quad 0\n`;
    text += `${s(6)}${list.map((n) => `.balign 2\nn_${n}:\n.short 0\n.asciz "${n}"\n`).join('')}`;
    text += `${s(7)}dll${i}:\n.asciz "${dll}"\n`;
  });
  return `${text}${s(3)}.long 0, 0, 0, 0, 0\n`;
}

/** ld finds that list only in objects from its own tools, so its place is entered into the program's header here. */
function enter(file) {
  const b = fs.readFileSync(file);
  const pe = b.readUInt32LE(0x3c);
  const optional = pe + 24;
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0' || b.readUInt16LE(optional) !== 0x20b) throw new Error('not a 64-bit Windows program');
  const sections = optional + b.readUInt16LE(pe + 20);
  for (let i = 0; i < b.readUInt16LE(pe + 6); i++) {
    const at = sections + 40 * i;
    if (b.toString('latin1', at, at + 8).replace(/\0+$/, '') !== '.idata') continue;
    b.writeUInt32LE(b.readUInt32LE(at + 12), optional + 112 + 8);
    b.writeUInt32LE(60, optional + 112 + 12); // two libraries and the end mark, 20 bytes each
    b.writeUInt32LE(0, optional + 64); // the checksum, which only drivers need
    fs.writeFileSync(file, b);
    return;
  }
  throw new Error('no list of functions');
}

export function buildHelper() {
  fs.mkdirSync(out, { recursive: true });
  const names = [...new Set([...fs.readFileSync(from, 'utf8').matchAll(/^API .*$/gm)].flatMap(([line]) => [...line.matchAll(/API [\w *]*?(\w+)\(/g)].map((m) => m[1])))];
  const target = '--target=x86_64-pc-windows-gnu';
  const [object, list, listed] = ['helper.o', 'imports.s', 'imports.o'].map((f) => path.join(out, f));
  execFileSync('clang', [target, '-Os', '-Wall', '-Wextra', '-Werror', '-ffreestanding', '-fno-stack-protector', '-fno-asynchronous-unwind-tables', '-c', from, '-o', object], { stdio: 'inherit' });
  // ld makes no relocation table here, so the program must not contain a fixed address: Windows loads it anywhere
  if (/ADDR64/.test(execFileSync('objdump', ['-r', object], { encoding: 'utf8' }))) throw new Error('helper.c needs relocations');
  fs.writeFileSync(list, imports(names));
  execFileSync('clang', [target, '-c', list, '-o', listed], { stdio: 'inherit' });
  // 6.0, not 10.0: Windows 10 itself refuses to start a program that asks for subsystem 10.0 (error 0xC000007B); Wine doesn't mind
  execFileSync('ld', ['-m', 'i386pep', '--subsystem', 'console:6.0', '-e', 'start', '-s', '--no-insert-timestamp', '--dynamicbase', '--nxcompat', '--high-entropy-va', '-o', helper, object, listed], { stdio: 'inherit' });
  for (const f of [object, list, listed]) fs.rmSync(f);
  enter(helper);
  return helper;
}
if (process.argv[1] === import.meta.filename) console.log(buildHelper());
