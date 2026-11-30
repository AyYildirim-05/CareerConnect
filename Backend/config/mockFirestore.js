/**
 * In-Memory Firestore Provider
 * Provides a Firestore-compatible in-memory store for automated tests and
 * local development without requiring external cloud IAM credentials.
 */
function createMockFirestore() {
  const store = {
    users: new Map(),
    jobSeekers: new Map(),
    recruiters: new Map(),
    companies: new Map(),
    jobPostings: new Map(),
    savedJobs: new Map(),
    applications: new Map()
  };

  function getMap(coll) {
    if (!store[coll]) store[coll] = new Map();
    return store[coll];
  }

  function applyUpdateFields(existing, data) {
    const next = { ...existing };
    for (const [key, rawValue] of Object.entries(data || {})) {
      const isIncrement =
        rawValue &&
        typeof rawValue === 'object' &&
        typeof rawValue.operand === 'number' &&
        rawValue.constructor &&
        rawValue.constructor.name === 'NumericIncrementTransform';

      if (key.includes('.')) {
        const parts = key.split('.');
        let cursor = next;
        for (let i = 0; i < parts.length - 1; i += 1) {
          const part = parts[i];
          cursor[part] =
            cursor[part] && typeof cursor[part] === 'object'
              ? { ...cursor[part] }
              : {};
          cursor = cursor[part];
        }
        const leaf = parts[parts.length - 1];
        cursor[leaf] = isIncrement
          ? (Number(cursor[leaf]) || 0) + rawValue.operand
          : rawValue;
      } else {
        next[key] = isIncrement
          ? (Number(next[key]) || 0) + rawValue.operand
          : rawValue;
      }
    }
    return next;
  }

  function createDocRef(coll, id) {
    const map = getMap(coll);
    return {
      id,
      collection(subName) {
        return createCollectionRef(`${coll}/${id}/${subName}`);
      },
      async get() {
        const item = map.get(id);
        return {
          id,
          exists: Boolean(item),
          data: () => (item ? { ...item } : undefined)
        };
      },
      async set(data) {
        map.set(id, { ...data, id });
      },
      async update(data) {
        const existing = map.get(id) || {};
        map.set(id, { ...applyUpdateFields(existing, data), id });
      },
      async delete() {
        map.delete(id);
      }
    };
  }

  function createQuery(coll, filters = [], limitNum = null, orderSpec = null) {
    return {
      where(field, op, val) {
        return createQuery(
          coll,
          [...filters, { field, op, val }],
          limitNum,
          orderSpec
        );
      },
      orderBy(field, direction = 'asc') {
        return createQuery(coll, filters, limitNum, { field, direction });
      },
      limit(n) {
        return createQuery(coll, filters, n, orderSpec);
      },
      async get() {
        const map = getMap(coll);
        let items = Array.from(map.values());

        for (const f of filters) {
          if (f.op === '==') {
            items = items.filter(
              (item) => String(item[f.field]) === String(f.val)
            );
          } else if (f.op === 'array-contains') {
            items = items.filter(
              (item) =>
                Array.isArray(item[f.field]) && item[f.field].includes(f.val)
            );
          } else if (f.op === '>') {
            items = items.filter(
              (item) => item[f.field] !== undefined && item[f.field] > f.val
            );
          } else if (f.op === '>=') {
            items = items.filter(
              (item) => item[f.field] !== undefined && item[f.field] >= f.val
            );
          } else if (f.op === '<') {
            items = items.filter(
              (item) => item[f.field] !== undefined && item[f.field] < f.val
            );
          } else if (f.op === '<=') {
            items = items.filter(
              (item) => item[f.field] !== undefined && item[f.field] <= f.val
            );
          }
        }

        if (orderSpec) {
          const { field, direction } = orderSpec;
          items.sort((a, b) => {
            const av = a[field] == null ? '' : String(a[field]);
            const bv = b[field] == null ? '' : String(b[field]);
            const cmp = av.localeCompare(bv);
            return direction === 'desc' ? -cmp : cmp;
          });
        }

        if (typeof limitNum === 'number' && limitNum > 0) {
          items = items.slice(0, limitNum);
        }

        const docs = items.map((item) => ({
          id: item.id,
          exists: true,
          data: () => ({ ...item }),
          ref: createDocRef(coll, item.id)
        }));

        return {
          empty: docs.length === 0,
          size: docs.length,
          docs
        };
      }
    };
  }

  function createCollectionRef(name) {
    return {
      doc(id) {
        const docId = id
          ? String(id)
          : `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        return createDocRef(name, docId);
      },
      where(field, op, val) {
        return createQuery(name, [{ field, op, val }]);
      },
      orderBy(field, direction = 'asc') {
        return createQuery(name, [], null, { field, direction });
      },
      limit(n) {
        return createQuery(name, [], n);
      },
      async get() {
        return createQuery(name, []).get();
      }
    };
  }

  const firestore = {
    collection(name) {
      return createCollectionRef(name);
    },
    async runTransaction(callback) {
      const operations = [];
      const transaction = {
        async get(refOrQuery) {
          return refOrQuery.get();
        },
        set(ref, data) {
          operations.push(() => ref.set(data));
          return transaction;
        },
        update(ref, data) {
          operations.push(() => ref.update(data));
          return transaction;
        },
        delete(ref) {
          operations.push(() => ref.delete());
          return transaction;
        }
      };

      const result = await callback(transaction);
      for (const op of operations) {
        await op();
      }
      return result;
    },
    batch() {
      const operations = [];
      return {
        set(ref, data) {
          operations.push(() => ref.set(data));
        },
        update(ref, data) {
          operations.push(() => ref.update(data));
        },
        delete(ref) {
          operations.push(() => ref.delete());
        },
        async commit() {
          for (const op of operations) {
            await op();
          }
        }
      };
    },
    async runTransaction(updateFunction) {
      const transaction = {
        async get(ref) {
          return ref.get();
        },
        set(ref, data) {
          ref.set(data);
        },
        update(ref, data) {
          ref.update(data);
        },
        delete(ref) {
          ref.delete();
        }
      };
      return updateFunction(transaction);
    }
  };

  return firestore;
}

module.exports = createMockFirestore;
