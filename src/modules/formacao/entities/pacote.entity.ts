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

@Entity('pacote')
export class Pacote {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @Column({ type: 'varchar', name: 'nome', length: 150 })
  nome!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 400, nullable: true })
  descricao!: string | null;

  @Column({ type: 'numeric', name: 'preco', precision: 14, scale: 2 })
  preco!: string;

  @Column({ type: 'smallint', name: 'aulas_teoricas_incluidas' })
  aulasTeoricasIncluidas!: number;

  @Column({ type: 'smallint', name: 'aulas_praticas_incluidas' })
  aulasPraticasIncluidas!: number;

  @Column({ type: 'boolean', name: 'inclui_taxas_exame' })
  incluiTaxasExame!: boolean;

  @Column({ type: 'smallint', name: 'prestacoes_max' })
  prestacoesMax!: number;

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
