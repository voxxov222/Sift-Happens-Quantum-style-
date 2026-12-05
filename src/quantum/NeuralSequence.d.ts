export type Config={seed:number;width:number;epochs:number;leak:number;perturbIndex:number;delta:number;mediaGain:number;mediaValue:number};
export type Trace={i:number;input:number;hidden:number[];prediction:number;target:number|null};
export type Frame={i:number;baseline:Trace;intervention:Trace;hiddenRms:number;predictionDelta:number};
export type Result={config:Config;values:number[];adjusted:number[];trainCount:number;testCount:number;normalization:{mean:number;scale:number;clip:number};weights:number[][];inputWeights:number[];bias:number[];readout:number[];trainingLoss:number[];frames:Frame[];metrics:{mae:number;persistenceMAE:number;interventionMAE:number;maxHiddenRms:number;maxPredictionDelta:number;preInterventionMax:number;identicalControl:boolean};notes:string};
export function parseSequence(raw:string):number[];
export function runNetwork(values:number[],config:Config):Result;