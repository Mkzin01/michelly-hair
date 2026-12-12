// Dados fixos do salão, partilhados pelo painel e pelo cartão da cliente.
// O que está aqui não precisa de ir dentro do link do cartão, por isso o link fica mais curto.
// n: nome do salão · o: primeiro nome · ph: telemóvel com 351 · ig: Instagram sem @ · rv: link das avaliações Google
// need: carimbos para o prémio · min: valor mínimo (€) para carimbo · vip: visitas para Cliente Dourada
var SALAO = { n: 'Michelly Hair', o: 'Michelly', ph: '', ig: '', rv: '', need: 5, min: 30, vip: 10 };
// Códigos curtos das categorias de serviço (usados no link)
// Supabase: endereço do projeto e chave pública (os dados estão protegidos pelas regras de acesso)
var SB = { url: 'https://wdatrcpencnctnyavmcs.supabase.co', key: 'sb_publishable_qAs5OqfFMHQty2x8SVVCOw_7h_PyKM2' };
var CAT_CODE = { coloracao: 'c', madeixas: 'm', balayage: 'b', alisamento: 'a', tratamento: 't', corte: 'k', outro: 'o' };
var CAT_NAME = { c: 'Coloração', m: 'Madeixas', b: 'Balayage', a: 'Alisamento', t: 'Tratamento', k: 'Corte / Brushing', o: 'Outro serviço' };
