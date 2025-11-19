// accountStore.ts

export interface Account {
  id: number; // always 1
  balance: number;
}

class AccountUtility {
  private dbName = "TradeSignalDB";
  private storeName = "account";
  private db: IDBDatabase | null = null;

  async init() {
    if (this.db) return;

    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(this.dbName, 1);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;
            if (!db.objectStoreNames.contains(this.storeName)) {
                const store = db.createObjectStore(this.storeName, { keyPath: "id" });
                // Initialize with starting balance
                store.add({ id: 1, balance: 100 });
            }
        };
    });
  }

  private async getStore(mode: IDBTransactionMode) {
    if (!this.db) await this.init();
    return this.db!.transaction([this.storeName], mode).objectStore(this.storeName);
  }

  async getBalance(): Promise<number> {
    const store = await this.getStore("readonly");
    return new Promise((resolve, reject) => {
      const request = store.get(1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve((request.result as Account)?.balance ?? 0);
    });
  }

  async setBalance(newBalance: number): Promise<void> {
    const store = await this.getStore("readwrite");
    return new Promise((resolve, reject) => {
      const request = store.put({ id: 1, balance: newBalance });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }

  async deductTakerFee(fee: number): Promise<boolean> {
    const store = await this.getStore("readwrite");
    return new Promise((resolve, reject) => {
      const getRequest = store.get(1);

      getRequest.onerror = () => reject(getRequest.error);
      getRequest.onsuccess = () => {
        const account = getRequest.result as Account | undefined;
        if (!account) {
          resolve(false);
          return;
        }

        account.balance -= fee;
        if (account.balance < 0) account.balance = 0; // optional, prevent negative

        const updateRequest = store.put(account);
        updateRequest.onerror = () => reject(updateRequest.error);
        updateRequest.onsuccess = () => resolve(true);
      };
    });
  }
}

export const accountStore = new AccountUtility();
accountStore.init().catch((err) => console.error("Failed to init account store:", err));
