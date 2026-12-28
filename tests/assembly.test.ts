import test from 'node:test';
import assert from 'node:assert/strict';
import {constantsOf,songOf,voicesOf,waveOf,tablesOf,bytesOf,effectSounds,moveSounds,musicNumbers} from '../src/assembly';
const constants=constantsOf('\t.equ\tW00,\t0x80\t@ WAIT\n\t.equ\tW02,\tW00+2\t@\n\t.equ\tGOTO,\t0xb2\n\t.equ\tFINE,\t0xb1\n\t.equ\tVOL,\t0xbe\n\t.equ\tmxv,\t0x7F\n\t.equ\tc_v,\t0x40\n\t.equ\tPAN,\t0xbf\n.equ    DirectSound, \t0x00\n.equ \tCn3, 60\n.equ\tKeySplit, \t0x40\n.equ\tSquareWave1, 1\n.equ\tWaveDuty50, 2');
test('a song becomes bytes whose jumps point inside it',()=>{
 const song=songOf(`	.include "MPlayDef.s"
	.equ	seq_014_grp, bank_000
	.equ	seq_014_pri, 50
	.equ	seq_014_rev, 178
	.equ	seq_014_mvl, 100
	.section .rodata
	.global	seq_014
	.align	2
@**** Track 01 ****@
seq_014_0:
	.byte		VOL   , 56*seq_014_mvl/mxv
	.byte		PAN   , c_v-10
	.byte	W02
	.byte	GOTO
	 .word	seq_014_0 + 0x2
	.byte	FINE
seq_014_1:
	.byte	FINE
	.align	2
seq_014:
	.byte	2	@ NumTrks
	.byte	0	@ NumBlks
	.byte	seq_014_pri	@ Priority
	.byte	seq_014_rev	@ Reverb
	.word	seq_014_grp
	.word	seq_014_0
	.word	seq_014_1
	.end`,'seq_014',constants);
 assert.deepEqual([song.bank,song.priority,song.reverb,song.tracks],['bank_000',50,178,[0,11]]);
 assert.deepEqual([...song.code],[0xbe,44,0xbf,54,0x82,0xb2,2,0,0,0,0xb1,0xb1]);
});
test('an empty song has no tracks',()=>{
 assert.deepEqual(songOf('seq_804:\n\t.byte\t0\n\t.byte\t0\n\t.byte\t127\n\t.byte\t0\n\t.word\tbank_026','seq_804',constants),{bank:'bank_026',priority:127,reverb:0,tracks:[],code:new Uint8Array()});
});
test('voices keep their sample, duty or split table',()=>{
 const voices=voicesOf(`bank_000:
	.byte	DirectSound
	.byte	Cn3
	.byte	0x00
	.byte	0x00
	.word	wave_007
	.byte	255, 242, 51, 231
	.byte	KeySplit
	.byte	0x0
	.byte	0x0
	.byte	0x0
	.word	bank_001
	.word	map_000
	.byte	SquareWave1
	.byte	Cn3
	.byte	0x00
	.byte	0x00
	.word	WaveDuty50
	.byte	0, 1, 15, 0`,constants);
 assert.deepEqual(voices,[{type:0,key:60,length:0,pan:0,sound:'wave_007',envelope:[255,242,51,231]},{type:0x40,key:0,length:0,pan:0,sound:'bank_001',keys:'map_000'},{type:1,key:60,length:0,pan:0,sound:2,envelope:[0,1,15,0]}]);
});
test('split tables are found on their own and at the end of a bank',()=>{
 assert.deepEqual(tablesOf('map_000:\n\t.byte\t0x00, 0x01',constants),{map_000:new Uint8Array([0,1])});
 assert.deepEqual(tablesOf('bank_026:\n\t.byte\tCn3\nmap_003:\n\t.byte\t5, 6',constants),{map_003:new Uint8Array([5,6])});
});
test('samples keep their pitch and loop, and drop padding',()=>{
 const text=(flags:string)=>`wave_000:
	.hword	0x0000, ${flags}
	.word	0x46ED00 @ Mid-C pitch ~4539.25 Hz
	.word	1 @ Loop Start
	.word	3 @ Loop End
	.byte	0x00, 0x7F, 0x80, 0x01		@ #----X----#`;
 assert.deepEqual(waveOf(text('0x4000')),{pitch:0x46ed00,loop:1,samples:new Uint8Array([0,127,128])});assert.equal(waveOf(text('0x0000')).loop,undefined);
 assert.throws(()=>waveOf(text('0x4000').replace('.word	3','.word	9')),/shorter/);
 assert.deepEqual([...bytesOf('gbwave_000:\n\t.byte\t0x00, 0x01\n\t.byte\t0x02')],[0,1,2]);
});
test('the game says which sound belongs to an effect or move',()=>{
 const text='    [0] = {.animType = 0, .unk10 = -1, .unk14 = 0},\n    [21] = {.animType = 3, .effectId = 2, .unk8 = 4, .animId = 0, .unk10 = 620, .unk14 = 0},\n    [MOVE_TACKLE] = {.unk0 = 0, .unk10 = 1, .soundEffectId = 344, .unk1C = 0},\n    [MOVE_EMBER] = {.unk0 = 0, .soundEffectId = STOP_SOUND_EFFECT, .unk1C = 4},\n';
 assert.deepEqual(effectSounds(text),{'21':620});assert.deepEqual(moveSounds(text),{TACKLE:344});
});
test('music numbers follow the game’s list, with its gaps and comments',()=>{
 assert.deepEqual(musicNumbers('enum MusicID\n{\n    MUS_BASE = 1,\n    MUS_SWAMP, // Plays in A, B\n    // 3 - 99 are blank\n    MUS_STEEL = 100,\n    MUS_TINY,\n};\nenum Other { X };'),{MUS_BASE:1,MUS_SWAMP:2,MUS_STEEL:100,MUS_TINY:101});
});
