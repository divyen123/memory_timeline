import { getMemories } from "./services/api.js";

export const categories = ["Personal","Family","Friends","Travel","School","Work","Other"];

const isCount = value=>Number.isSafeInteger(value) && value >= 0;

export function hasCategoryCounts(counts, total){
  if(!counts || !categories.every(key=>counts[key] === undefined || isCount(counts[key]))){
    return false;
  }
  return categories.reduce((sum, key)=>sum + (counts[key] ?? 0), 0) === total;
}

// Older profiles only include the overall total. The filtered timeline returns
// its full active count even when we request just one item from the first page.
export async function loadCategoryCounts(total, signal){
  const entries = await Promise.all(categories.filter(key=>key !== "Other").map(async category=>{
    const {data} = await getMemories({category, page:1, limit:1}, signal);
    if(!isCount(data?.total)){ throw new Error("Missing category total"); }
    return [category, data.total];
  }));

  // Match the profile aggregation, which also groups unrecognized categories under Other.
  const other = total - entries.reduce((sum, [, count])=>sum + count, 0);
  if(!isCount(other)){ throw new Error("Inconsistent category totals"); }
  return {...Object.fromEntries(entries), Other:other};
}
