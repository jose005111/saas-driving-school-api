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
import { CategoriaCarta } from './categoria-carta.entity';
import { Escola } from '../../escolas/entities/escola.entity';

@Entity('curriculo')
export class Curriculo {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @Column({ type: 'varchar', name: 'nome', length: 150 })
  nome!: string;

  @Column({ type: 'smallint', name: 'aulas_teoricas_minimas' })
  aulasTeoricasMinimas!: number;

  @Column({ type: 'smallint', name: 'aulas_praticas_minimas' })
  aulasPraticasMinimas!: number;

  @Column({ type: 'date', name: 'vigente_desde' })
  vigenteDesde!: string;

  @Column({ type: 'date', name: 'vigente_ate', nullable: true })
  vigenteAte!: string | null;

  @Column({ type: 'boolean', name: 'ativo' })
  ativo!: boolean;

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

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;
}
