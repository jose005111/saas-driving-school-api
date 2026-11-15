import {
  Entity,
  PrimaryColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CategoriaCarta } from '../../formacao/entities/categoria-carta.entity';
import { Instrutor } from './instrutor.entity';

@Entity('instrutor_categoria')
export class InstrutorCategoria {
  @PrimaryColumn({ type: 'uuid', name: 'instrutor_id' })
  instrutorId!: string;

  @PrimaryColumn({ type: 'uuid', name: 'categoria_id' })
  categoriaId!: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'criado_em' })
  criadoEm!: Date;

  @ManyToOne(() => Instrutor, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'instrutor_id' })
  instrutor?: Instrutor;

  @ManyToOne(() => CategoriaCarta, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'categoria_id' })
  categoria?: CategoriaCarta;
}
