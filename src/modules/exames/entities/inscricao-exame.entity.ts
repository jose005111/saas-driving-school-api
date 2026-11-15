import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Cobranca } from '../../financeiro/entities/cobranca.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { SessaoExame } from './sessao-exame.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('inscricao_exame')
export class InscricaoExame {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'sessao_exame_id' })
  sessaoExameId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'uuid', name: 'cobranca_id', nullable: true })
  cobrancaId!: string | null;

  @Column({ type: 'smallint', name: 'tentativa' })
  tentativa!: number;

  @Column({ type: 'numeric', name: 'taxa_valor', precision: 14, scale: 2 })
  taxaValor!: string;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({ type: 'varchar', name: 'resultado', length: 10 })
  resultado!: string;

  @Column({
    type: 'numeric',
    name: 'nota',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  nota!: string | null;

  @Column({ type: 'varchar', name: 'observacoes', length: 400, nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'registado_por', nullable: true })
  registadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => SessaoExame, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'sessao_exame_id' })
  sessaoExame?: SessaoExame;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Cobranca, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'cobranca_id' })
  cobranca?: Cobranca;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'registado_por' })
  registado?: Utilizador;
}
