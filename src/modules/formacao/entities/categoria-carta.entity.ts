import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('categoria_carta')
export class CategoriaCarta {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'varchar', name: 'codigo', length: 10 })
  codigo!: string;

  @Column({ type: 'varchar', name: 'nome', length: 100 })
  nome!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 300, nullable: true })
  descricao!: string | null;

  @Column({ type: 'smallint', name: 'idade_minima' })
  idadeMinima!: number;

  @Column({ type: 'boolean', name: 'ativa' })
  ativa!: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'atualizado_em' })
  atualizadoEm!: Date;

  @DeleteDateColumn({
    type: 'timestamptz',
    name: 'eliminado_em',
    nullable: true,
  })
  eliminadoEm!: Date | null;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;
}
