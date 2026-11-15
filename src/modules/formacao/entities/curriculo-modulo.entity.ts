import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Curriculo } from './curriculo.entity';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('curriculo_modulo')
export class CurriculoModulo {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'curriculo_id' })
  curriculoId!: string;

  @Column({ type: 'smallint', name: 'ordem' })
  ordem!: number;

  @Column({ type: 'varchar', name: 'nome', length: 150 })
  nome!: string;

  @Column({ type: 'varchar', name: 'tipo', length: 10 })
  tipo!: string;

  @Column({ type: 'smallint', name: 'aulas_previstas' })
  aulasPrevistas!: number;

  @Column({ type: 'text', name: 'descricao', nullable: true })
  descricao!: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Curriculo, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'curriculo_id' })
  curriculo?: Curriculo;
}
