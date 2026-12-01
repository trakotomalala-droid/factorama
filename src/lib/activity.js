// Libellés des événements d'un projet (fil d'activité, timeline, rapport de fin de projet).
export const ACTION_LABEL = {
  brief_cree: 'a créé le brief', brief_envoye: 'a envoyé le brief', projet_demarre: 'a démarré', livraison: 'a livré', valide: 'a validé',
  retouche: 'a demandé une retouche sur', brief_oral_demande: 'a demandé un brief oral sur', brief_oral_pris: 'a pris le brief oral de',
  reassigne: 'a réassigné', statut_force: 'a changé le statut de', brief_supprime: 'a supprimé un brief', client_cree: 'a créé le client',
  compte_cree: 'a créé le compte de', compte_modifie: 'a modifié le compte de',
  brief_oral_planifie: 'a planifié le brief oral de', brief_oral_fait: 'a fait le brief oral de', ajout_tache: 'a ajouté une tâche sur',
  demande_client: 'a noté une demande du client sur', tache_terminee: 'a terminé une tâche sur', tache_rouverte: 'a rouvert une tâche sur',
  tache_supprimee: 'a supprimé une tâche sur', projet_termine: 'a terminé le projet', projet_rouvert: 'a rouvert le projet',
};

/** Version courte pour la timeline d'un projet (le projet est déjà connu). */
export const TIMELINE = {
  brief_cree: ['Brief créé', 'file'], brief_envoye: ['Brief envoyé aux créas', 'send'], brief_oral_planifie: ['Brief oral planifié', 'mic'],
  brief_oral_fait: ['Brief oral fait', 'mic'], projet_demarre: ['Projet démarré, dossier créé', 'folder'], livraison: ['Livraison', 'upload'],
  valide: ['Livraison validée', 'check'], retouche: ['Retouche demandée', 'edit'], ajout_tache: ['Ajout', 'plus'], demande_client: ['Demande du client', 'chat'],
  tache_terminee: ['Tâche terminée', 'check'], tache_rouverte: ['Tâche rouverte', 'history'], tache_supprimee: ['Tâche retirée', 'trash'],
  reassigne: ['Équipe modifiée', 'users'], statut_force: ['Statut modifié par la direction', 'settings'], projet_termine: ['Projet terminé', 'finish'],
  projet_rouvert: ['Projet rouvert', 'history'], brief_oral_demande: ['Brief oral demandé', 'mic'], brief_oral_pris: ['Brief oral pris', 'mic'],
};
