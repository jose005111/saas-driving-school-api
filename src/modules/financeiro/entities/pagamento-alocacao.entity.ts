import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Cobranca } from './cobranca.entity';
import { Escola } from '../../escolas/entities/escola.entity';
import { Pagamento } from './pagamento.entity';

@Entity('pagamento_alocacao')
export class PagamentoAlocacao {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ type: 'uuid', name: 'escola_id' })
  escolaId!: string;

  @Column({ type: 'uuid', name: 'pagamento_id' })
  pagamentoId!: string;

  @Column({ type: 'uuid', name: 'cobranca_id' })
  cobrancaId!: string;

  @Column({ type: 'numeric', name: 'valor', precision: 14, scale: 2 })
  valor!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Escola, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'escola_id' })
  escola?: Escola;

  @ManyToOne(() => Pagamento, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'pagamento_id' })
  pagamento?: Pagamento;

  @ManyToOne(() => Cobranca, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'cobranca_id' })
  cobranca?: Cobranca;
}
