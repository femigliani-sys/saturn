/*
  SATURN ESPORTS — CONFIGURAÇÃO EDITÁVEL
  Atualize aqui preços, disponibilidade, redes e dados de lançamentos quando a equipe confirmar.
  Preço vazio/null mantém a indicação “Em breve” e impede qualquer checkout real.
*/
window.SATURN_CONFIG = {
  announcement: 'O próximo nível começa aqui.',
  product: {
    id: 'jersey-oficial',
    name: 'Jersey Oficial Saturn',
    category: 'SATURN ESPORTS · UNIFORME OFICIAL',
    price: null, // Ex.: 149.90 (não preencher até confirmar)
    currency: 'BRL',
    availability: 'Em breve',
    sizes: ['P', 'M', 'G', 'GG', 'Outro / consultar'],
    images: [
      { src: 'assets/jersey-frente.png', alt: 'Jersey Saturn frente' },
      { src: 'assets/jersey-costas.png', alt: 'Jersey Saturn costas' }
    ],
    description: 'Jersey oficial em preto e laranja, com identidade Saturn Esports. As informações finais de material, tamanhos e disponibilidade serão atualizadas pela equipe.'
  },
  maps: [
    { id: 'fortnite', game: 'Fortnite', name: 'Próximo projeto Saturn', description: 'Novos detalhes serão divulgados pela equipe.', status: 'Em desenvolvimento', price: null, purchaseUrl: '', delivery: '' },
    { id: 'fivem', game: 'FiveM', name: 'Universo Saturn', description: 'Informações e disponibilidade em breve.', status: 'Em preparação', price: null, purchaseUrl: '', delivery: '' }
  ],
  players: { fortnite: [], fivem: [] }, // Adicione perfis somente após confirmação da equipe.
  socials: { discord: '', instagram: '', tiktok: '', youtube: '' }, // Cole URLs públicas oficiais quando disponíveis.
  legal: { storeTermsUrl: '', privacyUrl: '', contactEmail: '' }
};
