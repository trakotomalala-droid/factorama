const $ = (id) => document.getElementById(id);
const etat = (txt, cls) => { $('etat').textContent = txt; $('etat').className = cls || ''; };
window.reglages.lire().then((c) => { $('adresse').value = c.server; $('adresse').select(); });
async function essayer() {
  etat('Je vérifie…');
  const r = await window.reglages.essayer($('adresse').value.trim());
  if (r.ok) etat(`Trouvé ! FACTORAMA répond à ${r.origin}.`, 'ok');
  else etat('Je ne trouve pas FACTORAMA à cette adresse. Vérifiez qu’elle s’ouvre dans votre navigateur.', 'ko');
  return r.ok;
}
$('essayer').onclick = essayer;
$('ok').onclick = async () => {
  $('ok').disabled = true;
  if (await essayer()) await window.reglages.enregistrer($('adresse').value.trim());
  $('ok').disabled = false;
};
$('adresse').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('ok').click(); });
