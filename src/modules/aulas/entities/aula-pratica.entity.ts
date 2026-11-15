import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';
import { Filial } from '../../escolas/entities/filial.entity';
import { Instrutor } from '../../pessoal/entities/instrutor.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';
import { Veiculo } from '../../frota/entities/veiculo.entity';

@Entity('aula_pratica')
export class AulaPratica {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'filial_id' })
  filialId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'uuid', name: 'instrutor_id' })
  instrutorId!: string;

  @Column({ type: 'uuid', name: 'veiculo_id' })
  veiculoId!: string;

  @Column({ type: 'timestamptz', name: 'inicio' })
  inicio!: Date;

  @Column({ type: 'timestamptz', name: 'fim' })
  fim!: Date;

  @Column({ type: 'varchar', name: 'tipo', length: 15 })
  tipo!: string;

  @Column({ type: 'varchar', name: 'estado', length: 10 })
  estado!: string;

  @Column({
    type: 'varchar',
    name: 'ponto_partida',
    length: 200,
    nullable: true,
  })
  pontoPartida!: string | null;

  @Column({ type: 'integer', name: 'km_inicial', nullable: true })
  kmInicial!: number | null;

  @Column({ type: 'integer', name: 'km_final', nullable: true })
  kmFinal!: number | null;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'timestamptz', name: 'cancelado_em', nullable: true })
  canceladoEm!: Date | null;

  @Column({ type: 'uuid', name: 'cancelado_por', nullable: true })
  canceladoPor!: string | null;

  @Column({
    type: 'varchar',
    name: 'motivo_cancelamento',
    length: 300,
    nullable: true,
  })
  motivoCancelamento!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Filial, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'filial_id' })
  filial?: Filial;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'instrutor_id' })
  instrutor?: Instrutor;

  @ManyToOne(() => Veiculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'veiculo_id' })
  veiculo?: Veiculo;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'cancelado_por' })
  cancelado?: Utilizador;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
