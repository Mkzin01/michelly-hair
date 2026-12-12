// Dados fixos do salão, partilhados pelo painel e pelo cartão da cliente.
// O que está aqui não precisa de ir dentro do link do cartão, por isso o link fica mais curto.
// n: nome do salão · o: primeiro nome · ph: telemóvel com 351 · ig: Instagram sem @ · rv: link das avaliações Google
// need: carimbos para o prémio · min: valor mínimo (€) para carimbo · vip: visitas para Cliente Dourada
var SALAO = { n: 'Michelly Hair', o: 'Michelly', ph: '', ig: '', rv: '', need: 5, min: 50, vip: 10 };
// Códigos curtos das categorias de serviço (usados no link)
// Supabase: endereço do projeto e chave pública (os dados estão protegidos pelas regras de acesso)
var SB = { url: 'https://wdatrcpencnctnyavmcs.supabase.co', key: 'sb_publishable_qAs5OqfFMHQty2x8SVVCOw_7h_PyKM2' };
// Nomes com maiúsculas: "karla gomes" → "Karla Gomes", "MARIA DA SILVA" → "Maria da Silva".
// Palavras com maiúsculas a meio (ex.: McDonald) ficam como estão.
function nameCase(s) {
  var small = { da: 1, de: 1, di: 1, do: 1, das: 1, dos: 1, e: 1 };
  return String(s || '').trim().replace(/\s+/g, ' ').split(' ').map(function (w, i) {
    var lw = w.toLocaleLowerCase('pt-PT');
    if (i > 0 && small[lw]) return lw;
    if (w !== lw && w !== w.toLocaleUpperCase('pt-PT')) return w;
    return lw.replace(/(^|[-'’])(\p{L})/gu, function (m, a, b) { return a + b.toLocaleUpperCase('pt-PT'); });
  }).join(' ');
}
var CAT_CODE = { coloracao: 'c', madeixas: 'm', balayage: 'b', alisamento: 'a', tratamento: 't', corte: 'k', outro: 'o' };
var CAT_NAME = { c: 'Coloração', m: 'Madeixas', b: 'Balayage', a: 'Alisamento', t: 'Tratamento', k: 'Corte / Brushing', o: 'Outro serviço' };
