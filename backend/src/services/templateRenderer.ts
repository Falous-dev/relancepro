export interface TemplateVariables {
  prenom: string;
  enseigne: string;
  lien_avis: string;
  montant?: string;
}

export function renderTemplateString(
  template: string,
  vars: TemplateVariables
): string {
  return template
    .replace(/\{\{\s*prenom\s*\}\}/gi, vars.prenom)
    .replace(/\{\{\s*enseigne\s*\}\}/gi, vars.enseigne)
    .replace(/\{\{\s*lien_avis\s*\}\}/gi, vars.lien_avis)
    .replace(/\{\{\s*montant\s*\}\}/gi, vars.montant ?? '');
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEmailHtml(params: {
  bodyText: string;
  signature: string;
  unsubscribeUrl: string;
  confirmUrl?: string;
  openPixelUrl?: string;
}): string {
  const escapedBody = escapeHtml(params.bodyText).replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#1D4ED8;text-decoration:underline;">$1</a>'
  );
  const paragraphs = escapedBody
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0;line-height:1.55;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const signatureBlock = params.signature.trim()
    ? `<div style="margin-top:18px;padding-top:12px;border-top:1px solid #E2E0D8;color:#5C5A54;font-size:13px;line-height:1.5;">${escapeHtml(
        params.signature.trim()
      ).replace(/\n/g, '<br/>')}</div>`
    : '';

  const confirmBlock = params.confirmUrl
    ? `<p style="margin:16px 0 0 0;font-size:13px;"><a href="${escapeHtml(
        params.confirmUrl
      )}" style="color:#1D4ED8;text-decoration:underline;">Confirmer la réception ou mettre à jour votre réponse</a></p>`
    : '';

  const pixel = params.openPixelUrl
    ? `<img src="${escapeHtml(params.openPixelUrl)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;" />`
    : '';

  return `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:24px;background-color:#F7F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#141413;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E0D8;padding:28px;">
      ${paragraphs}
      ${confirmBlock}
      ${signatureBlock}
    </div>
    <div style="max-width:560px;margin:14px auto 0 auto;font-size:12px;color:#6E6C66;line-height:1.4;">
      Vous recevez cet e-mail dans le cadre d'un suivi client.
      <a href="${escapeHtml(params.unsubscribeUrl)}" style="color:#5C5A54;text-decoration:underline;">Se désinscrire des relances</a>.
    </div>
    ${pixel}
  </body>
</html>`;
}
