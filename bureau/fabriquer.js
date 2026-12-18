// Fabrique les applications Brio pour Mac (Apple Silicon et Intel) et Windows, dans le dossier paquets/.
// Usage : npm install puis npm run paquets
const { packager } = require('@electron/packager');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const NOMS = { 'darwin-arm64': 'Brio-Mac-AppleSilicon', 'darwin-x64': 'Brio-Mac-Intel', 'win32-x64': 'Brio-Windows' };
const INST = path.join(__dirname, 'installeurs');
/** Un dossier prêt à copier sur le volume partagé : l'application, l'installeur et le mode d'emploi, puis un zip. */
function assembler(c, dossier) {
  const nom = NOMS[c]; const dest = path.join(__dirname, 'paquets', nom);
  fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  if (c.startsWith('darwin')) {
    // L'application est rangée à part : on ne doit pas l'ouvrir directement (le Mac dirait « endommagé »), on passe par l'installeur.
    fs.mkdirSync(path.join(dest, 'fichiers'));
    fs.renameSync(path.join(dossier, 'Brio.app'), path.join(dest, 'fichiers', 'Brio.app'));
    fs.copyFileSync(path.join(INST, 'INSTALLER-BRIO.command'), path.join(dest, 'INSTALLER-BRIO.command'));
    fs.chmodSync(path.join(dest, 'INSTALLER-BRIO.command'), 0o755);
  } else {
    fs.renameSync(dossier, path.join(dest, 'Brio'));
    fs.copyFileSync(path.join(INST, 'INSTALLER-BRIO.bat'), path.join(dest, 'INSTALLER-BRIO.bat'));
  }
  fs.copyFileSync(path.join(INST, 'LISEZ-MOI.txt'), path.join(dest, 'LISEZ-MOI.txt'));
  fs.rmSync(dossier, { recursive: true, force: true });
  const zip = path.join(__dirname, 'paquets', `${nom}.zip`); fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-qry', '--symlinks', zip, nom], { cwd: path.join(__dirname, 'paquets') });
  return zip;
}

const cibles = process.argv.slice(2).length ? process.argv.slice(2) : ['darwin-arm64', 'darwin-x64', 'win32-x64'];
(async () => {
  for (const c of cibles) {
    const [platform, arch] = c.split('-');
    const out = await packager({
      dir: __dirname, out: path.join(__dirname, 'paquets'), overwrite: true, platform, arch,
      name: 'Brio', executableName: platform === 'win32' ? 'Brio' : undefined,
      icon: path.join(__dirname, platform === 'darwin' ? 'icone.icns' : 'icone.ico'),
      appBundleId: 'mg.facto.brio', appCategoryType: 'public.app-category.productivity',
      appCopyright: 'Facto', win32metadata: { CompanyName: 'Facto', FileDescription: 'Brio (FACTORAMA)', ProductName: 'Brio' },
      extendInfo: { LSUIElement: false, NSHumanReadableCopyright: 'Facto' },
      ignore: [/^\/paquets/, /^\/fabriquer\.js$/, /^\/node_modules/, /^\/installeurs/, /^\/icone\.(icns|ico)$/],
      prune: true, asar: true,
    });
    console.log('OK', assembler(c, out[0]));
  }
})().catch((e) => { console.error(e); process.exit(1); });
