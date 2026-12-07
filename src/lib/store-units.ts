export function sameReceivingUnit(fiscal: string, stock: string) {
  const normalize = (unit: string) => {
    const value = unit.toUpperCase().trim().replace(/\.$/, "");
    return ["UN", "UNI", "UND", "UNID"].includes(value) ? "UN" : value;
  };
  return normalize(fiscal) === normalize(stock);
}
