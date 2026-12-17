import { getMajorVersion } from '../utils/env.js';
import { showSaveRecoveryNotice } from './saveRecoveryNotice.js';

const SAVE_RETRY_DELAYS_MS = [100, 300];
const pendingSaves = new Map();

/**
 * GameWorks OAK プロジェクト共通のデータ管理クラス
 */
export class DataManager {
    #recoveryNotice;
    #retryTimer;

    /**
     * @param {string} [gameId] - ゲーム識別子。渡された場合はインスタンスとして動作し、データがgameIdのキー配下にカプセル化されます。
     */
    constructor(gameId) {
        if (gameId) {
            this.gameId = gameId;
            const rawJson = localStorage.getItem(gameId);
            try {
                this.cache = rawJson ? JSON.parse(rawJson) : {};
            } catch (e) {
                this.cache = {};
            }
        }
    }

    /**
     * キャッシュ内の指定キー의 データを単純に返します。
     * @param {string} key - キー
     * @returns {*} データ
     */
    getValue(key) {
        if (!this.cache) return undefined;
        return this.cache[key];
    }

    /**
     * キャッシュの指定キーにデータを保存し、localStorage全体を保存します。
     * @param {string} key - キー
     * @param {*} value - 保存する値
     */
    setValue(key, value) {
        if (!this.gameId || !this.cache) return;
        this.cache[key] = value;
        this.save();
    }

    /**
     * インスタンス用のマイグレーション機能付きデータ取得メソッド。
     * キャッシュ（gameId配下）からデータを取得し、マイグレーションを適用して返します。
     * @param {string} key - 保存キー
     * @param {object} migrationMap - 初期化とマイグレーションの定義
     * @returns {object} データ本体
     */
    getSavedData(key, migrationMap) {
        if (!this.cache) return migrationMap.init();

        let wrapper = this.cache[key];

        if (!wrapper) {
            // データ不在時は初期化
            const initialData = migrationMap.init();
            this.setSavedData(key, initialData);
            return initialData;
        }

        // 期待する構造 (v/d) でない場合は初期化
        if (!wrapper || typeof wrapper !== 'object' || !('v' in wrapper) || !('d' in wrapper)) {
            const initialData = migrationMap.init();
            this.setSavedData(key, initialData);
            return initialData;
        }

        // マイグレーションの実行
        let data = wrapper.d;
        let currentDataVersion = wrapper.v;
        const appVersion = getMajorVersion();
        let migrated = false;

        // バージョン番号を取り出し、昇順にソート
        const versions = Object.keys(migrationMap)
            .filter(k => k !== 'init')
            .map(Number)
            .filter(n => !isNaN(n))
            .sort((a, b) => a - b);

        for (const v of versions) {
            if (currentDataVersion < v && v <= appVersion) {
                data = migrationMap[v](data);
                currentDataVersion = v;
                migrated = true;
            }
        }

        if (migrated) {
            wrapper.d = data;
            wrapper.v = currentDataVersion;
            this.save();
        }

        return data;
    }

    /**
     * インスタンス用のマイグレーション機能付きデータ保存メソッド。
     * データをラップしてキャッシュ（gameId配下）に保存し、localStorage全体を保存します。
     * @param {string} key - 保存キー
     * @param {object} data - 保存するデータ本体
     */
    setSavedData(key, data) {
        if (!this.gameId || !this.cache) return;
        this.cache[key] = {
            v: getMajorVersion(),
            d: data
        };
        this.save();
    }

    /**
     * キャッシュデータ全体を localStorage にシリアライズ保存します。
     */
    save() {
        if (!this.gameId || !this.cache) return;

        const data = JSON.stringify(this.cache);
        // 同じゲームの古い保存要求が、後からストレージを書き戻すのを防ぐ。
        const previous = pendingSaves.get(this.gameId);
        if (previous && previous !== this) previous.#finishRecovery();

        if (this.#write(data)) {
            this.#finishRecovery();
            return;
        }
        if (this.#retryTimer !== undefined) return;

        pendingSaves.set(this.gameId, this);
        this.#scheduleRetry(0);
    }

    #write(data) {
        try {
            localStorage.setItem(this.gameId, data);
        } catch {
            return false;
        }

        return true;
    }

    #finishRecovery() {
        pendingSaves.delete(this.gameId);
        clearTimeout(this.#retryTimer);
        this.#retryTimer = undefined;
        this.#hideSaveFailure();
    }

    #scheduleRetry(index) {
        this.#retryTimer = setTimeout(() => {
            this.#retryTimer = undefined;
            let data;
            try {
                data = JSON.stringify(this.cache);
            } catch {
                // キャッシュが待機中にシリアライズできない状態になった場合は通知する。
                this.#showSaveFailure();
                return;
            }
            if (this.#write(data)) {
                this.#finishRecovery();
                return;
            }

            const nextIndex = index + 1;
            if (nextIndex < SAVE_RETRY_DELAYS_MS.length) {
                this.#scheduleRetry(nextIndex);
            } else {
                this.#showSaveFailure();
            }
        }, SAVE_RETRY_DELAYS_MS[index]);
    }

    #showSaveFailure() {
        if (this.#recoveryNotice) return;

        const notice = showSaveRecoveryNotice(() => {
            if (this.#recoveryNotice !== notice) return;
            this.#hideSaveFailure();
            this.save();
        });
        this.#recoveryNotice = notice;
    }

    #hideSaveFailure() {
        this.#recoveryNotice?.remove();
        this.#recoveryNotice = undefined;
    }
}
