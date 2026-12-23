// Registers the ZTH bot's slash commands with Discord. Run once (and again whenever
// the commands below change):  node bot/register.js
// Needs env vars DISCORD_APP_ID and DISCORD_BOT_TOKEN.
const APP = process.env.DISCORD_APP_ID || '1574075870379778159', TOKEN = process.env.DISCORD_BOT_TOKEN;
if (!TOKEN) { console.error('Set DISCORD_BOT_TOKEN (PowerShell: $env:DISCORD_BOT_TOKEN="...")'); process.exit(1); }

// The players offered in the command menus. If an account changes in players.json,
// change it here too and run this file again.
const players = [
  { name: 'C.A', value: 'QQQ2RYLP0' },
  { name: 'ZTH|Matt', value: 'GR0RVJ0CG' },
  { name: 'ZTH|xuli_8', value: 'RRLRRLYG9' },
];
// Name, description and options of each slash command (type 3 = text).
const commands = [
  { name: 'stats', description: 'Stats actuelles (un joueur, ou toute l\'équipe)', options: [
    { name: 'joueur', description: 'Quel joueur', type: 3, required: false, choices: players } ] },
  { name: 'classe', description: 'Classement classé de l\'équipe' },
  { name: 'maj', description: 'Forcer une mise à jour des stats maintenant' },
  { name: 'notifs', description: 'Activer ou couper les notifications', options: [
    { name: 'etat', description: 'on ou off', type: 3, required: true, choices: [ { name: 'on', value: 'on' }, { name: 'off', value: 'off' } ] } ] },
  { name: 'semaine', description: 'Résumé de la semaine de l\'équipe' },
  { name: 'compare', description: 'Comparer deux joueurs', options: [
    { name: 'joueur1', description: 'Premier joueur', type: 3, required: true, choices: players },
    { name: 'joueur2', description: 'Deuxième joueur', type: 3, required: true, choices: players } ] },
  { name: 'map', description: 'Meilleures et pires maps d\'un joueur', options: [
    { name: 'joueur', description: 'Quel joueur', type: 3, required: false, choices: players } ] },
  { name: 'brawler', description: 'Brawlers d\'un joueur', options: [
    { name: 'joueur', description: 'Quel joueur', type: 3, required: false, choices: players } ] },
  { name: 'records', description: "Records de l'équipe" },
  { name: 'panneau', description: 'Afficher le panneau de contrôle avec les boutons' },
];

// Sends the whole list to Discord, replacing the previous one.
const r = await fetch(`https://discord.com/api/v10/applications/${APP}/commands`, {
  method: 'PUT', headers: { Authorization: `Bot ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(commands),
});
console.log(r.status, r.ok ? '✅ Commandes enregistrées' : await r.text());
