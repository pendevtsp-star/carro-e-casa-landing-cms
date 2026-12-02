export type GoogleReviewCard = {
  authorName: string;
  authorPhotoUrl: string;
  rating: number;
  text: string;
  reviewUrl: string;
};

export const googleReviewsUrl =
  "https://www.google.com/search?kgmid=%2Fg%2F11p5x4n7m2&hl=pt-BR&q=Loja+Carro+%26+Casa+-+Produtos+Automotivos+em+Macei%C3%B3#lrd=0x70145906b3d7a9d:0x8bcad1f0a3b6ad6c,1,,,,";

export const curatedGoogleReviews = [
  {
    authorName: "Evellyn",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a/ACg8ocJXRNm8LVWgvAWvSgC3tmmjvM59_bObrfrYEuqZLeeDOUXmNw=s64-c-rp-mo-ba12-br100",
    rating: 5,
    text: "Gostei muito da loja, o atendimento foi impecável e encontrei tudo o que precisava, os preços são ótimos e a variedade de produtos é incrível.",
    reviewUrl: "https://share.google/I42clhsNP0aPBJauK",
  },
  {
    authorName: "Pedrosegundo Nicolau",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a-/ALV-UjXR5P19O83S5x6b7U_12IBaDVgnQ3lMLRct0DAqGBG-UTZuALTA=s64-c-rp-mo-br100",
    rating: 5,
    text: "Pronto Atendimento Rapidez Super Recomendo .....",
    reviewUrl: "https://share.google/hnEMOPZX40yPC8fL8",
  },
  {
    authorName: "luiz silva",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a-/ALV-UjXpivZwPm1g9Y5dVfdVA2ZNbEJzF0QpSlFa8h0cFgaCqrj4ZUyI=s64-c-rp-mo-br100",
    rating: 5,
    text: "Excelente atendimento, os produtos são de extrema qualidade; preços bem acessíveis!!",
    reviewUrl: "https://share.google/UXCaF9jq9dvYjM8nw",
  },
  {
    authorName: "Emanuel Republicano",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a-/ALV-UjX_75Cc31ymnzrQEVaduYZlOdfeW2lP6bPN5qRr0E71hwqstiE=s64-c-rp-mo-br100",
    rating: 5,
    text: "Loja com variedade enorme de produtos e sem contar o atendimento que foi excelente. Profissionais super educados e atenciosos",
    reviewUrl: "https://share.google/I6z2xdbiB2pDYQyje",
  },
  {
    authorName: "Pedro Albuquerque",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a-/ALV-UjX--vz5xYvs-_cIiJunWP3HMkbocLRZ1CyPn-cTydnn-HPD38i9gA=s64-c-rp-mo-ba12-br100",
    rating: 5,
    text: "Tudo mais produtos do que imaginava para os cuidados do carro e do lar, vale apena demais ir conferir pessoalmente!",
    reviewUrl: "https://share.google/NWTMgMWjhzaDDfeil",
  },
  {
    authorName: "Ricardo Alexandre Lima",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a/ACg8ocIr0Q4KaaUhprescQzkswQw34MxR60FGXdMJgy8MfrirBNwTg=s64-c-rp-mo-ba12-br100",
    rating: 5,
    text: "Produtos de excelentes marcas com suporte de como utilizar corretamente cada um na própria loja. Recomendo.",
    reviewUrl: "https://share.google/jzrwek6sZZt4ACMaf",
  },
  {
    authorName: "Felipe",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a/ACg8ocKpj2qMMSa2Kt6xwX5Pnlzm9hUM4lIYWKdDURkXfvXktmnvKQ=s64-c-rp-mo-br100",
    rating: 5,
    text: "Excelente atendimento, preço justo. Ótima primeira experiência, voltarei sempre.",
    reviewUrl: "https://share.google/8cnRwfQ5iQwkdKlD7",
  },
  {
    authorName: "João Marcos",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a/ACg8ocLP1mPuVH7fbXae_pZZSs92kPIAjo7ZjyoDmkbaK5up2w1_pA=s64-c-rp-mo-ba12-br100",
    rating: 5,
    text: "Ótimo atendimento, local muito organizado, parabéns.",
    reviewUrl: "https://share.google/7pbSbzqyjRbjDrgl5",
  },
  {
    authorName: "Artur Guilherme",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a-/ALV-UjW4roYBIDJZkOYdoRkraoVrznmIU_7B8Y7-mnrtgq9fjqh-8wsq9A=s64-c-rp-mo-br100",
    rating: 5,
    text: "Ótimo atendimento, diversidade imensa de produtos e trazendo constante novidades do mercado... Estão de parabéns sempre pela qualidade que nos oferece.👏🏾👏🏾👏🏾👏🏾",
    reviewUrl: "https://share.google/D9TZhDd0Zs4dPjaVQ",
  },
  {
    authorName: "Wellington Moraes",
    authorPhotoUrl:
      "https://lh3.googleusercontent.com/a/ACg8ocKUtj3cZ9ubXWtOPukIfSEUzdYPXu84cjMt6w8R35kfQdKn2Q=s64-c-rp-mo-br100",
    rating: 5,
    text: "Muito bem atendido e achei todos os produtos que precisava",
    reviewUrl: "https://share.google/9RqdN7dVK5FMX3H0m",
  },
] satisfies GoogleReviewCard[];
