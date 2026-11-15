import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AulaPratica } from './aula-pratica.entity';
import { CurriculoModulo } from '../../formacao/entities/curriculo-modulo.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Instrutor } from '../../pessoal/entities/instrutor.entity';
import { Matricula } from '../../matriculas/entities/matricula.entity';
import { Utilizador } from '../../acesso/entities/utilizador.entity';

@Entity('avaliacao')
export class Avaliacao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'matricula_id' })
  matriculaId!: string;

  @Column({ type: 'uuid', name: 'aula_pratica_id', nullable: true })
  aulaPraticaId!: string | null;

  @Column({ type: 'uuid', name: 'modulo_id', nullable: true })
  moduloId!: string | null;

  @Column({ type: 'uuid', name: 'avaliador_id', nullable: true })
  avaliadorId!: string | null;

  @Column({ type: 'varchar', name: 'tipo', length: 20 })
  tipo!: string;

  @Column({ type: 'date', name: 'data_avaliacao' })
  dataAvaliacao!: string;

  @Column({
    type: 'numeric',
    name: 'nota',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  nota!: string | null;

  @Column({ type: 'numeric', name: 'nota_maxima', precision: 5, scale: 2 })
  notaMaxima!: string;

  @Column({ type: 'varchar', name: 'resultado', length: 10, nullable: true })
  resultado!: string | null;

  @Column({ type: 'text', name: 'observacoes', nullable: true })
  observacoes!: string | null;

  @Column({ type: 'uuid', name: 'criado_por', nullable: true })
  criadoPor!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Matricula, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'matricula_id' })
  matricula?: Matricula;

  @ManyToOne(() => AulaPratica, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'aula_pratica_id' })
  aulaPratica?: AulaPratica;

  @ManyToOne(() => CurriculoModulo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'modulo_id' })
  modulo?: CurriculoModulo;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'avaliador_id' })
  avaliador?: Instrutor;

  @ManyToOne(() => Utilizador, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'criado_por' })
  criado?: Utilizador;
}
