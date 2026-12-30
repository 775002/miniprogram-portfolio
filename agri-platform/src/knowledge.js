'use strict';

/**
 * 本地权威知识片段（RAG 检索源）。
 * 生产环境可替换为向量库检索，这里用轻量关键词打分保持零依赖可运行。
 */
const KNOWLEDGE_BASE = [
  {
    id: 'kb-heat',
    title: '热带作物高温热害防控',
    source: '《热带作物种植手册》第 4 章',
    keywords: ['温度', '高温', '热害', '降温', '湿帘', '遮阳'],
    content: '香蕉等热带作物适宜温度为 24-32 摄氏度。棚温持续超过 35 摄氏度时，应先开启顶部通风与湿帘风机，再展开外遮阳网；避免在正午高温时段大量喷水，防止蒸腾失衡。'
  },
  {
    id: 'kb-humidity',
    title: '大棚湿度调控与病害预防',
    source: '《农业物联网系统设计规范》附录 B',
    keywords: ['湿度', '加湿', '除湿', '通风', '喷雾', '烂根'],
    content: '空气相对湿度低于 40% 时应启动微喷雾加湿；高于 90% 时需加强通风排湿。夜间湿度过高易诱发真菌性病害，应配合土壤墒情数据综合判断，不得仅凭湿度推断病虫害。'
  },
  {
    id: 'kb-soil',
    title: '土壤墒情与滴灌策略',
    source: '《热带作物水肥一体化指南》',
    keywords: ['土壤', '墒情', '滴灌', '灌溉', '缺水'],
    content: '苗期土壤含水率低于 30% 时启动滴灌，单次灌溉以 15 至 20 分钟为宜，间隔 2 小时以上；高温时段应避开正午灌溉，减少根系热应激。'
  },
  {
    id: 'kb-light',
    title: '光照管理与补光',
    source: '《设施农业光照调控技术》',
    keywords: ['光照', '补光', '遮阳', '阴天'],
    content: '热带作物光补偿点约为 800 lux，连续阴天低于该值时建议启用 LED 补光。强光季节应保留 30% 遮光率，避免叶片灼伤。'
  },
  {
    id: 'kb-waxapple',
    title: '海南莲雾环境管理要点',
    source: '《海南热带水果优质栽培技术》',
    keywords: ['莲雾', '黑珍珠', '黑金刚', '洋蒲桃', '落果', '炭疽病'],
    content: '莲雾适宜温度为 25 至 30 摄氏度，低于 12 摄氏度易落花落果，高于 35 摄氏度需加强通风降温。空气湿度以 70% 至 85% 为宜，高于 90% 时易诱发炭疽病，应配合通风排湿。根系忌积水，土壤含水率低于 40% 时滴灌补水，单次 15 至 20 分钟。花果期需充足光照，低于 25000 lux 建议补光。'
  },
  {
    id: 'kb-ai-guard',
    title: 'AI 农业决策可信性要求',
    source: '《数字孪生在智慧农业中的应用研究》',
    keywords: ['AI', '幻觉', '可信度', '诊断', '病虫害', '图像'],
    content: '环境数据不能单独作为病虫害诊断依据。任何涉及病害、虫害的结论必须附带图像或人工巡检证据，否则应标记为可疑输出并转人工复核。'
  }
];

const normalize = (text) => String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function bigrams(text) {
  const source = normalize(text);
  const tokens = [];
  for (let i = 0; i < source.length - 1; i += 1) tokens.push(source.slice(i, i + 2));
  if (!tokens.length && source) tokens.push(source);
  return tokens;
}

function frequencies(tokens) {
  const map = new Map();
  for (const token of tokens) map.set(token, (map.get(token) || 0) + 1);
  return map;
}

const DOC_TOKENS = KNOWLEDGE_BASE.map((item) =>
  bigrams(`${item.title} ${item.keywords.join(' ')} ${item.content}`)
);
const DOC_FREQ = DOC_TOKENS.map(frequencies);
const DOCUMENT_FREQUENCY = new Map();
for (const freq of DOC_FREQ) {
  for (const term of freq.keys()) DOCUMENT_FREQUENCY.set(term, (DOCUMENT_FREQUENCY.get(term) || 0) + 1);
}
const idf = (term) => Math.log((1 + DOC_TOKENS.length) / (1 + (DOCUMENT_FREQUENCY.get(term) || 0))) + 1;

function vectorize(freq) {
  const vector = new Map();
  let norm = 0;
  for (const [term, count] of freq.entries()) {
    const weight = count * idf(term);
    vector.set(term, weight);
    norm += weight * weight;
  }
  return { vector, norm: Math.sqrt(norm) || 1 };
}

const DOC_VECTORS = DOC_FREQ.map(vectorize);

function cosine(queryVector, docVector) {
  let dot = 0;
  for (const [term, weight] of queryVector.vector.entries()) {
    const other = docVector.vector.get(term);
    if (other) dot += weight * other;
  }
  return dot / (queryVector.norm * docVector.norm);
}

/**
 * 轻量向量检索：字符二元组 + IDF 加权余弦相似度，并叠加关键词命中加权。
 * 不依赖外部 Embedding 服务，离线可用；替换为真实向量库时保持该函数签名即可。
 */
function retrieve(query, limit = 3) {
  const text = String(query || '');
  const queryVector = vectorize(frequencies(bigrams(text)));
  const scored = KNOWLEDGE_BASE.map((item, index) => {
    const keywordHits = item.keywords.filter((keyword) => text.includes(keyword)).length;
    return { item, score: cosine(queryVector, DOC_VECTORS[index]) + keywordHits * 0.12 };
  })
    .filter((entry) => entry.score > 0.02)
    .sort((a, b) => b.score - a.score);

  const picked = (scored.length ? scored : KNOWLEDGE_BASE.map((item) => ({ item, score: 0 })))
    .slice(0, limit)
    .map((entry) => entry.item);
  return picked;
}

module.exports = { KNOWLEDGE_BASE, retrieve };
