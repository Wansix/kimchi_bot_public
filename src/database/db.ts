import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();
const DB_TOKEN = process.env.DB_TOKEN;

// PostgreSQL 연결 설정
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || `postgresql://postgres:${DB_TOKEN}@switchback.proxy.rlwy.net:43684/railway`
});

// // 테이블 초기화 함수
// async function initializeTables() {
//   try {
//     // // 테이블 삭제
//     // await pool.query(`
//     //   DROP TABLE IF EXISTS tokens;
//     // `);

//     // 테이블 생성
//     await pool.query(`
//       -- 토큰 테이블 생성
//       CREATE TABLE IF NOT EXISTS tokens (
//         id SERIAL PRIMARY KEY,
//         name VARCHAR(255) NOT NULL,
//         symbol VARCHAR(50) NOT NULL,
//         contract_address VARCHAR(50) NOT NULL UNIQUE,
//         image TEXT,
//         description TEXT,
//         last_tx VARCHAR(255),
//         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//         updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
//       );
//     `);
//     // console.log('테이블이 성공적으로 생성되었습니다.');
//   } catch (err) {
//     console.error('테이블 생성 중 오류 발생:', err);
//     throw err;
//   }
// }

// // 테이블 초기화 실행
// initializeTables();

export default pool; 