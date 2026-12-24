import { readFile, writeFile } from "node:fs/promises";

const guidance = {
  en: "For an AuthnRequest, compare the SP callback with AssertionConsumerServiceURL, not Destination. If the URL is missing, check the indexed or default ACS in the SP metadata.",
  ko: "AuthnRequest에서는 서비스 제공자(SP)의 콜백 주소를 Destination이 아니라 AssertionConsumerServiceURL과 비교합니다. 주소가 없으면 SP 메타데이터에서 요청에 지정된 번호의 ACS 또는 기본 ACS를 확인합니다.",
  ja: "AuthnRequest では SP のコールバック先を Destination ではなく AssertionConsumerServiceURL と比較します。URL がない場合は、SP のメタデータで指定された番号の ACS または既定の ACS を確認します。",
  es: "En una AuthnRequest, compara la URL de retorno del SP con AssertionConsumerServiceURL, no con Destination. Si falta la URL, busca el ACS por índice o el predeterminado en los metadatos del SP.",
  "zh-CN": "对于 AuthnRequest，请将 SP 回调地址与 AssertionConsumerServiceURL 比较，而非 Destination。若未提供地址，请在 SP 元数据中查找指定索引对应的 ACS 或默认 ACS。",
  "zh-TW": "針對 AuthnRequest，請將 SP 回呼網址與 AssertionConsumerServiceURL 比對，而非 Destination。若未提供網址，請在 SP 中繼資料中查找指定索引對應的 ACS 或預設 ACS。",
  fr: "Pour une AuthnRequest, comparez l’URL de retour du SP à AssertionConsumerServiceURL et non à Destination. Si l’URL manque, consultez les métadonnées du SP pour trouver l’ACS indiqué par l’index ou l’ACS par défaut.",
  de: "Vergleiche bei einer AuthnRequest die Rückrufadresse des SP mit AssertionConsumerServiceURL, nicht mit Destination. Fehlt die URL, prüfe den ACS mit dem angegebenen Index oder den Standard-ACS in den SP-Metadaten.",
  pt: "Em uma AuthnRequest, compare a URL de retorno do SP com AssertionConsumerServiceURL, não com Destination. Se a URL estiver ausente, procure o ACS pelo índice ou o ACS padrão nos metadados do SP.",
  vi: "Với AuthnRequest, hãy so sánh URL gọi lại của SP với AssertionConsumerServiceURL, không phải Destination. Nếu thiếu URL, hãy tra ACS theo chỉ mục hoặc ACS mặc định trong siêu dữ liệu của SP.",
};

const inputs = {
  en: "Paste a redirect URL containing SAMLRequest, a SAMLResponse form field, Base64, or raw XML.",
  ko: "SAMLRequest가 포함된 리디렉션 URL, SAMLResponse 양식 필드, Base64 문자열 또는 원본 XML을 붙여넣으세요.",
  ja: "SAMLRequest を含むリダイレクト URL、SAMLResponse フォームフィールド、Base64 文字列、または生の XML を貼り付けます。",
  es: "Pega una URL de redirección con SAMLRequest, un campo de formulario SAMLResponse, una cadena Base64 o XML sin procesar.",
  "zh-CN": "粘贴包含 SAMLRequest 的重定向 URL、SAMLResponse 表单字段、Base64 字符串或原始 XML。",
  "zh-TW": "貼上含有 SAMLRequest 的重新導向 URL、SAMLResponse 表單欄位、Base64 字串或原始 XML。",
  fr: "Collez une URL de redirection contenant SAMLRequest, un champ de formulaire SAMLResponse, une chaîne Base64 ou du XML brut.",
  de: "Füge eine Weiterleitungs-URL mit SAMLRequest, ein SAMLResponse-Formularfeld, eine Base64-Zeichenfolge oder XML im Rohformat ein.",
  pt: "Cole uma URL de redirecionamento com SAMLRequest, um campo de formulário SAMLResponse, uma sequência em Base64 ou XML bruto.",
  vi: "Dán URL chuyển hướng có SAMLRequest, trường biểu mẫu SAMLResponse, chuỗi Base64 hoặc XML thô.",
};

for (const [lang, text] of Object.entries(guidance)) {
  const file = new URL(`../src/i18n/${lang}.js`, import.meta.url);
  const source = await readFile(file, "utf8");
  const catalog = (await import(file.href)).default;
  const current = catalog.tools["saml-decoder"].edu.p2;
  const key = JSON.stringify(current);
  if (source.split(key).length !== 2) throw new Error(`Ambiguous SAML help in ${lang}`);
  const intro = current.split(" <br><br>")[0].replace(/^[^.。]+[.。]/u, inputs[lang]);
  const next = source.replace(key, JSON.stringify(`${intro} <br><br>${text}`));
  if (next !== source) await writeFile(file, next);
}
