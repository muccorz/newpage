const bgmBase = "https://bgm.tv/img/smiles";
const lainBase = "https://lain.bgm.tv/img/smiles";

export type Smile = {
  code: string;
  url: string;
  group: "BGM" | "musume" | "blake";
};

const classicBgmSmiles: Smile[] = Array.from({ length: 14 }, (_, index) => {
  const number = index + 10;
  const extension = number === 11 || number === 23 ? "gif" : "png";
  return {
    code: `(bgm${number})`,
    url: `${bgmBase}/bgm/${number}.${extension}`,
    group: "BGM"
  };
});

const tvBgmSmiles: Smile[] = Array.from({ length: 102 }, (_, index) => ({
  code: `(bgm${index + 24})`,
  url: `${bgmBase}/tv/${String(index + 1).padStart(2, "0")}.gif`,
  group: "BGM"
}));

const versusBgmSmiles: Smile[] = Array.from({ length: 39 }, (_, index) => {
  const number = index + 200;
  return {
    code: `(bgm${number})`,
    url: `${bgmBase}/tv_vs/bgm_${number}.png`,
    group: "BGM"
  };
});

function themedSmiles(group: "musume" | "blake"): Smile[] {
  return Array.from({ length: 96 }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      code: `(${group}_${number})`,
      url: `${lainBase}/${group}/${group}_${number}.gif`,
      group
    };
  });
}

export const smiles: Smile[] = [
  ...classicBgmSmiles,
  ...tvBgmSmiles,
  ...versusBgmSmiles,
  ...themedSmiles("musume"),
  ...themedSmiles("blake")
];

export const smileUrlByCode = new Map(smiles.map((smile) => [smile.code, smile.url]));
export const smileCodePattern = /(\(bgm\d{1,3}\)|\(musume_\d{2}\)|\(blake_\d{2}\))/gi;
