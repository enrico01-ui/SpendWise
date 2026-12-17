export type DemoReceiptFixture = {
  id: string;
  merchantName: string;
  itemName: string;
  categoryName: string;
  totalAmount: number;
  purchaseDate: Date;
  imageFileName: string;
};

const demoPurchases = [
  {
    merchantName: "Kedai Senja Demo",
    itemName: "Paket makan siang sintetis",
    categoryName: "Makanan & Minuman",
    totalAmount: 48500,
  },
  {
    merchantName: "Transit Contoh",
    itemName: "Perjalanan demo",
    categoryName: "Transportasi",
    totalAmount: 27500,
  },
  {
    merchantName: "Toko Harian Fiktif",
    itemName: "Paket kebutuhan rumah sintetis",
    categoryName: "Belanja Harian",
    totalAmount: 112000,
  },
  {
    merchantName: "Studio Rekreasi Demo",
    itemName: "Tiket hiburan sintetis",
    categoryName: "Hiburan",
    totalAmount: 76000,
  },
  {
    merchantName: "Apotek Contoh",
    itemName: "Paket kesehatan sintetis",
    categoryName: "Kesehatan",
    totalAmount: 39500,
  },
] as const;

export const createDemoReceiptFixtures = (now: Date): DemoReceiptFixture[] => {
  const months = [-2, -1, 0].map((offset) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)),
  );

  return months.flatMap((month, monthIndex) => {
    const daysInMonth = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0),
    ).getUTCDate();

    return demoPurchases.map((purchase, purchaseIndex) => ({
      id: `d0000000-0000-4000-8000-${String(monthIndex * demoPurchases.length + purchaseIndex + 1).padStart(12, "0")}`,
      ...purchase,
      purchaseDate: new Date(
        Date.UTC(
          month.getUTCFullYear(),
          month.getUTCMonth(),
          Math.min(3 + purchaseIndex * 3, daysInMonth),
        ),
      ),
      imageFileName: `demo-receipt-${monthIndex + 1}-${purchaseIndex + 1}.svg`,
    }));
  });
};
