// Point d'entrée : vérifie la version de Node.js avant de lancer le serveur FACTORAMA.
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  console.error(`\n  FACTORAMA a besoin de Node.js 22.13 ou plus récent (version installée : ${process.versions.node}).`);
  console.error('  Installez la version « LTS » depuis https://nodejs.org puis relancez.\n');
  process.exit(1);
}
if (process.argv.includes('--check')) {
  const { config } = await import('./config.js');
  await import('./db.js');
  console.log(`Node ${process.versions.node} OK · base ${config.dataDir} OK · dossiers projet ${config.projectsDir}`);
  process.exit(0);
}
await import('./index.js');
