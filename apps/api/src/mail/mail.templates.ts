/** Gabarits d'emails transactionnels. Le contenu dynamique est échappé pour éviter toute injection HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title: string, body: string): string {
  return `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#1d2433;max-width:560px;margin:0 auto;padding:24px">
<h2 style="color:#16324f">${escapeHtml(title)}</h2>${body}
<p style="color:#6b7280;font-size:12px;margin-top:32px">SmartRecruit AI — cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
</body></html>`;
}

function button(url: string, label: string): string {
  return `<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#16324f;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>
<p style="font-size:13px;color:#6b7280">Si le bouton ne fonctionne pas, copiez ce lien : ${escapeHtml(url)}</p>`;
}

export function verifyEmailTemplate(firstName: string, url: string) {
  return {
    subject: 'Confirmez votre adresse email',
    html: layout(
      `Bonjour ${firstName},`,
      `<p>Confirmez votre adresse email pour activer votre compte SmartRecruit AI. Ce lien expire dans 24 heures.</p>${button(url, 'Confirmer mon email')}`,
    ),
    text: `Bonjour ${firstName},\nConfirmez votre adresse email (lien valable 24 h) : ${url}`,
  };
}

export function resetPasswordTemplate(firstName: string, url: string) {
  return {
    subject: 'Réinitialisation de votre mot de passe',
    html: layout(
      `Bonjour ${firstName},`,
      `<p>Une réinitialisation de mot de passe a été demandée pour votre compte. Ce lien expire dans 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>${button(url, 'Choisir un nouveau mot de passe')}`,
    ),
    text: `Bonjour ${firstName},\nRéinitialisez votre mot de passe (lien valable 1 h) : ${url}`,
  };
}

export function passwordChangedTemplate(firstName: string) {
  return {
    subject: 'Votre mot de passe a été modifié',
    html: layout(
      `Bonjour ${firstName},`,
      `<p>Le mot de passe de votre compte vient d'être modifié et toutes vos sessions ont été déconnectées. Si vous n'êtes pas à l'origine de ce changement, contactez immédiatement votre administrateur.</p>`,
    ),
    text: `Bonjour ${firstName},\nLe mot de passe de votre compte vient d'être modifié.`,
  };
}
