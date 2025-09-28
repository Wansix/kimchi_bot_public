// Solana RPC Polling 방식으로 김치밈 컨트랙트 거래 추적
// 실행 전: `npm install axios dotenv`

import axios from 'axios';
import * as dotenv from 'dotenv';
import { PublicKey } from '@solana/web3.js';
import { Metadata } from '@metaplex-foundation/mpl-token-metadata';
import { connection } from '../utils/connection';
import { amount, Metaplex } from '@metaplex-foundation/js';
import { BotService } from '../services/botService';
import sharp from 'sharp';
import * as fs from 'fs';
import * as path from 'path';
import { off } from 'process';
import { envName } from '..';
dotenv.config();

const TYPE_MINT = 'type_mint' as const;
const TYPE_TRADE = 'type_trade' as const;

const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const CONTRACT = process.env.KIMCHI_CONTRACT_ADDRESS || '';
const TOKEN_MINT = process.env.TOKEN_MINT_ADDRESS || '';
// const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
// const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const CHECK_AMOUNT = 0.2

const METADATA_PROGRAM_ID = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';

const formatAmount = (amount: number): string => {
  if (amount >= 1000000) {
    return `${(amount / 1000000).toFixed(2)}m`;
  } else if (amount >= 1000) {
    return `${(amount / 1000).toFixed(1)}k`;
  }
  return amount.toString();
};

let isStart = false;
let latestTx: string | null = null;
let isProcessingTxs = false; // processTxs 실행 중 플래그

const processTxs = async (botService: BotService, sigInfos: any) => {
    // 이미 실행 중이면 리턴
    if (isProcessingTxs) {
      console.log("processTxs가 이미 실행 중입니다. 중복 실행 방지.");
      return;
    }
    
    isProcessingTxs = true; // 실행 시작 플래그 설정
    
    try {
      // console.log(res.data);

      if (!sigInfos || sigInfos.length === 0) return;

      for (const tx of sigInfos.reverse()) {
        const signature =  tx.signature;
        console.log("signature: ", signature);

        const txRes = await axios.post(RPC_URL, {
          jsonrpc: '2.0',
          id: 1,
          method: 'getTransaction',
          params: [signature, { encoding: 'jsonParsed' }]
        });
        
        // 2초 대기
        // await new Promise(resolve => setTimeout(resolve, 1000));

        const txData = txRes.data
        const type = checkTransactionType(txData)

        console.log("type: ", type);
      
        if(type === TYPE_TRADE) {
          const tradeInfo = await getTradeInfo(txData)
          console.log("tradeInfo: ", tradeInfo);

          const tokenInfo = await botService.dbService.getTokenInfo(tradeInfo.mint)
          console.log("tokenInfo: ", tokenInfo);
          
          if(tokenInfo && tokenInfo.last_tx){
            if(tokenInfo.last_tx === signature){
              console.log("이미 존재하는 트랜잭션입니다.");
              continue;
            }
          }

          if(!tradeInfo.solAmount){
            console.log("거래 금액이 없습니다.");
            continue;
          }

          if(tradeInfo.solAmount && tradeInfo.solAmount < CHECK_AMOUNT){
            console.log("거래 금액이 너무 적습니다.");
            continue;
          }

          const metadata = await getTokenMetadata(tradeInfo.mint)
          console.log("metadata: ", metadata);

          const txTime = new Date(txData.result.blockTime * 1000).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
          const solscanLink = `https://solscan.io/tx/${signature}`;
          const tokenLink = `https://www.kimchimeme.fun/ko/token/${tradeInfo.mint}`;
          
          // 누가 샀는지 signer 조회
          const signer = getSigner(txData)
          const signerLink = `https://solscan.io/account/${signer}`;
          const shortSigner = signer ? `${signer.slice(0, 5)}...${signer.slice(-5)}` : '';
          console.log("signer: ", signer); 

     
          const msg = `🥬🌶️ 김치밈 거래 알림 🥬🌶️\n\n` +
                     `🏷️ 토큰: <a href="${tokenLink}">${metadata?.name} (${metadata?.symbol})</a>\n` +
                     `💰 수량: ${formatAmount(tradeInfo.amount)} (${tradeInfo.solAmount!} SOL)\n` +
                     `${tradeInfo.type === "buy" ? "🟢 유형: 매수" : "🔴 유형: 매도"}\n` +
                     `👤 구매자: <a href="${signerLink}">${shortSigner}</a>\n` +
                     `🔗 <a href="${solscanLink}">트랜잭션 확인</a>`;
          
          console.log("send msg :", msg);
          await botService.broadcastMessage(msg, { parse_mode: 'HTML' });

          //db에 token 정보 저장하고 거래 정보도 저장해줘
          try {
            console.log("토큰 저장 시도:", metadata);
            await botService.dbService.saveToken(metadata, tradeInfo.mint, signature);
            console.log("토큰 저장 성공")


          } catch (error) {
            console.error("데이터 저장 중 오류:", error);
          }

          return;
        }
          
      }
    } finally {
      isProcessingTxs = false; // 실행 완료 플래그 해제
    }
}

export async function pollTransactions(botService: BotService) {
  console.log("pollTransactions start");
  try {

    if(isStart){
      isStart = false;

      
      const res = await axios.post(RPC_URL, {
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignaturesForAddress',
        params: [CONTRACT, { limit: 10}]
      });
      // processTxs(botService, res.data.result);

      latestTx = res.data.result[0].signature;
      console.log("update firstlatestTx: ", latestTx);
    }else{
      
      const _lastestTx = latestTx ? latestTx : await botService.dbService.getLatestTx();
      console.log("latestTx: ", _lastestTx);
  
      const res = await axios.post(RPC_URL, {
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignaturesForAddress',
        params: [CONTRACT, { limit: 10, until: _lastestTx }]
      });

      console.log("res.data.result: ", res.data.result);

      // res.data.result가 존재하는지 확인
      if (!res.data.result || !Array.isArray(res.data.result)) {
        console.log("트랜잭션 데이터가 없거나 배열이 아닙니다.");
        return;
      }

      // tx 필터링하는데, db에 저장된 tx이면 제외
      const allLatestTx = await botService.dbService.getAllLatestTx();

      // 현재 시간과 5분 전 시간 계산
      const currentTime = Math.floor(Date.now() / 1000);
      const fiveMinutesAgo = currentTime - (5 * 60);

      const filteredTxs = res.data.result.filter((tx: any) => {
        // 이미 처리한 트랜잭션 제외
        if (allLatestTx.includes(tx.signature)) {
          console.log(`이미 처리한 트랜잭션 제외: ${tx.signature}`);
          return false;
        }
        
        // 5분 이상 오래된 트랜잭션 제외
        if (tx.blockTime && tx.blockTime < fiveMinutesAgo) {
          console.log(`오래된 트랜잭션 제외: ${tx.signature} (${new Date(tx.blockTime * 1000).toLocaleString()})`);
          return false;
        }
        
        return true;
      });
      console.log("filteredTxs: ", filteredTxs);

       // db에 lastestSignature 저장
       if(filteredTxs.length > 0){
        console.log("=== processTxs 호출 시작 ===", new Date().toISOString(), "트랜잭션 수:", filteredTxs.length);
        processTxs(botService, filteredTxs);
        latestTx = filteredTxs[0].signature;
        console.log("update latestTx: ", latestTx);
        console.log("=== processTxs 호출 완료 ===");
       }
      
    }
  }catch (err) {
    console.error('에러 발생:', (err as Error).message);
  }
}

export async function pollParsingGraduateTx(botService: BotService) {

  const baraBotAddress = process.env.BARA_BOT_ADDRESS || ''
  const minVolumeUsd = 50
  console.log("pollParsingGraduateTx start");

  const graduateTokens = await botService.dbService.getGraduateTokens();
  console.log("graduateTokens: ", graduateTokens);

  for (const token of graduateTokens) {
    const poolAddress = token.pool_address
    const poolTrades = await getPoolTrades(poolAddress, minVolumeUsd)

    const lastTx = await botService.dbService.getLatestTxByContractAddress(token.contract_address)
    console.log("lastTx: ", lastTx);

    if(poolTrades.data.length > 0){

      for (const trade of poolTrades.data) {
        const lastPoolTrade = trade
        console.log("lastPoolTrade: ", lastPoolTrade);

        if(lastTx === lastPoolTrade.attributes.tx_hash){
          console.log("lastTx: ", lastTx);
          console.log("이미 처리한 거래입니다.");
          break;
        }

        const txHash = lastPoolTrade.attributes.tx_hash
        const type = lastPoolTrade.attributes.kind

        let tokenAmount = 0
        let solAmount = ""
        if(type === "buy"){
          tokenAmount = lastPoolTrade.attributes.to_token_amount
          solAmount = parseFloat(lastPoolTrade.attributes.from_token_amount).toFixed(3)
        }else{
          tokenAmount = lastPoolTrade.attributes.from_token_amount
          solAmount = parseFloat(lastPoolTrade.attributes.to_token_amount).toFixed(3)
        }

        const signer = lastPoolTrade.attributes.tx_from_address

        console.log("tokenAmount: ", tokenAmount);

        const blockTimeStamp = lastPoolTrade.attributes.block_timestamp
        const blockTimeStampUnix = Math.floor(new Date(blockTimeStamp).getTime() / 1000)

        console.log("blockTimeStamp: ", blockTimeStamp);
        console.log("blockTimeStampUnix: ", blockTimeStampUnix);
        const currentTimeStamp = Math.floor(Date.now() / 1000)
        console.log("currentTimeStamp: ", currentTimeStamp);


        //5sePkCNY633LUhpmU45CoW1BdGY9HobHRzGVFd1Aks3STco4ZDow4Eq73b8Tuh9gWfBipGjDUJvFuXyvDcrXxTj2


        
        
        // 5분 이상 오래된 거래는 제외
        const fiveMinutesAgo = currentTimeStamp - (5 * 60);
        if (blockTimeStampUnix < fiveMinutesAgo) {
          console.log(`오래된 거래 제외: ${txHash} (${new Date(blockTimeStampUnix * 1000).toLocaleString()})`);
          continue;
        }



        // // 이미 처리한 거래인지 확인
        // if(token.last_tx === txHash) {
        //   console.log("이미 처리한 거래입니다:", txHash);
        //   continue;
        // }

        // const geckoTradeId = lastPoolTrade.id
        // console.log("geckoTradeId: ", geckoTradeId);

        const solscanLink = `https://solscan.io/tx/${txHash}`;
        const tokenLink = `https://www.kimchimeme.fun/ko/token/${token.contract_address}`;

        const signerLink = `https://solscan.io/account/${signer}`;
        const shortSigner = signer ? `${signer.slice(0, 5)}...${signer.slice(-5)}` : '';
        console.log("signer: ", signer); 

  
        const msg = `🥬🌶️ 김치밈 거래 알림 🥬🌶️\n\n` +
                   `🏷️ 토큰: <a href="${tokenLink}">${token.name} (${token.symbol})</a>\n` +
                   `💰 수량: ${formatAmount(tokenAmount)} (${solAmount!} SOL)\n` +
                   `${type === "buy" ? "🟢 유형: 매수" : "🔴 유형: 매도"}\n` +
                   `👤 구매자: <a href="${signerLink}">${shortSigner}</a>\n` +
                   `🔗 <a href="${solscanLink}">트랜잭션 확인</a>`;
        
        console.log("send msg :", msg);
        await botService.broadcastMessage(msg, { parse_mode: 'HTML' });
      }

      const updateLastTx = poolTrades.data[0].attributes.tx_hash
      await botService.dbService.updateLastTx(token.contract_address, updateLastTx)
      console.log(`token: ${token.contract_address} update lastTx: ${updateLastTx}`)
      
    }
  }
}


const getSigner = (txData: any) : string => {
  const accountKeys = txData.result?.transaction?.message?.accountKeys;
  let signer = "";
  for (const accountKey of accountKeys) {
    if (accountKey.signer) {
          signer = accountKey.pubkey;
        }
      }
      console.log("signer: ", signer);
  return signer.toString()
}
const checkTransactionType = (txData: any) => {
  const instructions = txData.result.meta.innerInstructions[0].instructions
  
  for (const instruction of instructions) {
    if (instruction.parsed.type === 'mintTo') {
      console.log("instruction: ", instruction);
      return TYPE_MINT
    }
  }
  return TYPE_TRADE;
}

const getTradeInfo = async (txData: any) => {
  const signer = getSigner(txData)
  const postTokenBalances = txData.result.meta.postTokenBalances
  let postTokenBalance = 0
  let mint = ""
  for (const _postTokenBalance of postTokenBalances) {
    if (_postTokenBalance.owner === signer) {
      postTokenBalance = Math.floor(_postTokenBalance.uiTokenAmount.uiAmount)
      mint = _postTokenBalance.mint
    }
  }

  const preTokenBalances = txData.result.meta.preTokenBalances
  let preTokenBalance = 0 
  for (const _preTokenBalance of preTokenBalances) {
    if (_preTokenBalance.owner === signer) {
      preTokenBalance = Math.floor(_preTokenBalance.uiTokenAmount.uiAmount)
      mint = _preTokenBalance.mint
    }
  }

  console.log("preTokenBalance: ", preTokenBalance);
  console.log("postTokenBalance: ", postTokenBalance);


  let type = ""
  let amount = 0
  if(postTokenBalance > preTokenBalance) {
    amount = postTokenBalance - preTokenBalance
    type = "buy"
   
  }else{
    amount = preTokenBalance - postTokenBalance
    type = "sell"
  }
  

  let solAmount
  if(type == "buy"){
    const innerInstructions = txData.result.meta.innerInstructions[0].instructions
  
    for (const innerInstruction of innerInstructions) {
      if(innerInstruction.parsed.type === "transfer" && 
        innerInstruction.programId === "11111111111111111111111111111111" &&
        innerInstruction.parsed.info.destination != "MKqKB1KLcrzgJb2iwQBNu5B823fJi2YkjU3Ycy6Q55D"
      ){
        const lamports = innerInstruction.parsed.info.lamports
        solAmount = Math.floor((lamports / 1e9) * 1000) / 1000; // 소수점 3자리까지 버림
      }
    }
  }else if(type == "sell"){

    const innerInstructions = txData.result.meta.innerInstructions[0].instructions
    
    let destination
    for (const innerInstruction of innerInstructions) {
      if(innerInstruction.parsed.type === "transfer"){
        if(innerInstruction.parsed.info.authority === signer){
          destination = innerInstruction.parsed.info.destination
        }
      }
    }
  
    console.log("destination: ", destination);
    // destination의 owner 조회
    const bondingCurveAddress = await getTokenOwner(destination)
    console.log("bondingCurveAddress: ", bondingCurveAddress);
  
    // bodingCurveAddress의 sol의 잔액변화 조회 - preBalance - postBalance
    const accountKeys = txData.result.transaction.message.accountKeys;
    const bondingCurveIndex = accountKeys.findIndex((account: { pubkey: string }) => account.pubkey === bondingCurveAddress);
    console.log("bondingCurveIndex: ", bondingCurveIndex);

  
    if (bondingCurveIndex !== -1) {
      const preBalance = txData.result.meta.preBalances[bondingCurveIndex];
      const postBalance = txData.result.meta.postBalances[bondingCurveIndex];

      console.log("preBalance: ", preBalance);
      console.log("postBalance: ", postBalance);
      const solChange = Math.abs((postBalance - preBalance) / 1e9); // lamports to SOL, 절대값
      console.log("solChange: ", solChange);
      solAmount = Math.floor(solChange * 1000) / 1000; // 소수점 3자리까지 버림

      console.log("solAmount: ", solAmount);
    }
  
  }
  
  return {
    type: type,
    amount: amount,
    mint: mint,
    solAmount: solAmount,
  } 



  // const amount = postTokenBalance - preTokenBalance

  // return amount
}

const getTokenOwner = async (tokenAccount: string) => {
  try {
    const accountInfo = await connection.getAccountInfo(new PublicKey(tokenAccount));
    if (!accountInfo) return null;
    
    // 토큰 계정 데이터에서 소유자 주소 파싱 (32바이트 오프셋)
    const ownerOffset = 32;
    const ownerBytes = accountInfo.data.slice(ownerOffset, ownerOffset + 32);
    const owner = new PublicKey(ownerBytes);
    
    console.log("토큰 소유자:", owner.toString());
    return owner.toString();
  } catch (error) {
    console.error('토큰 소유자 조회 중 오류:', error);
    return null;
  }
};

const getTokenMetadata = async (mint: string) => {
  try {
    const metaplex = new Metaplex(connection);
    const metadata = await metaplex.nfts().findByMint({ mintAddress: new PublicKey(mint) });
    return {
      name: metadata.json?.name,
      symbol: metadata.json?.symbol,
      image: metadata.json?.image,
      description: metadata.json?.description,
      attributes: metadata.json?.attributes
    };
  } catch (error) {
    console.error('메타데이터 조회 중 오류:', error);
    return null;
  }
};

// const test = async () => {
//   console.log("test");

//   const sig = '2H8Aa9KR6Mo1GzfTkPGrt8dZCcWsJAeizYQ4TCRGFruZwMZiqVr95pzfY2BMoUVeormwfbg8gjdkpm9YXHjnths9'

//   const txRes = await axios.post(RPC_URL, {
//     jsonrpc: '2.0',
//     id: 1,
//     method: 'getTransaction',
//     params: [sig, { encoding: 'jsonParsed' }]
//   });

//   const txData = txRes.data
//   const tradeInfo = await getTradeInfo(txData)
//   console.log("tradeInfo: ", tradeInfo);

//   if(!tradeInfo.solAmount){
//     console.log("거래 금액이 없습니다.");
//   }

//   if(tradeInfo.solAmount && tradeInfo.solAmount < 0.1){
//     console.log("거래 금액이 너무 적습니다.");
//   }


//   const metadata = await getTokenMetadata(tradeInfo.mint)
//   console.log("metadata: ", metadata);
// }

// test();

/**
 * GeckoTerminal API를 사용하여 특정 풀의 거래 내역을 가져옵니다
 * @param poolAddress 풀 주소
 * @param minVolumeUsd 최소 거래량 (USD)
 * @returns 거래 내역 데이터
 */
export const getPoolTrades = async (poolAddress: string, minVolumeUsd: number = 100) => {
  try {
    const config = {
      method: 'get' as const,
      maxBodyLength: Infinity,
      url: `https://api.geckoterminal.com/api/v2/networks/solana/pools/${poolAddress}/trades?trade_volume_in_usd_greater_than=${minVolumeUsd}`,
      headers: { 
        'accept': 'application/json'
      }
    };

    const response = await axios.request(config);
    return response.data;
  } catch (error) {
    console.error('GeckoTerminal API 호출 중 오류:', error);
    throw error;
  }
};

/**
 * 여러 풀의 거래 내역을 동시에 가져옵니다
 * @param poolAddresses 풀 주소 배열
 * @param minVolumeUsd 최소 거래량 (USD)
 * @returns 각 풀의 거래 내역 데이터
 */
export const getMultiplePoolTrades = async (poolAddresses: string[], minVolumeUsd: number = 100) => {
  try {
    const promises = poolAddresses.map(poolAddress => 
      getPoolTrades(poolAddress, minVolumeUsd)
    );
    
    const results = await Promise.allSettled(promises);
    
    return results.map((result, index) => ({
      poolAddress: poolAddresses[index],
      success: result.status === 'fulfilled',
      data: result.status === 'fulfilled' ? result.value : null,
      error: result.status === 'rejected' ? result.reason : null
    }));
  } catch (error) {
    console.error('여러 풀 거래 내역 조회 중 오류:', error);
    throw error;
  }
};

