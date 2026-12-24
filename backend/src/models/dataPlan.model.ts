import mongoose, {
  Document,
  Schema,
  Types,
} from "mongoose";

export type DataType =
  | "DATA"
  | "DATA_SHARE"
  | "GIFTING"
  | "AWOOF";

export interface IDataPlan extends Document {
  provider: Types.ObjectId;
  providerPlan: Types.ObjectId;

  providerMappings?: Array<{
    provider: Types.ObjectId;
    providerPlan: Types.ObjectId;
  }>;

  network: string;
  dataType: DataType;
  name: string;
  validity?: string;
  amount: number;
  active: boolean;
  sortOrder: number;
}

const ProviderMappingSchema = new Schema(
  {
    provider: {
      type: Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
    },
    providerPlan: {
      type: Schema.Types.ObjectId,
      ref: "ProviderPlan",
      required: true,
    },
  },
  {
    _id: false,
  }
);

const DataPlanSchema = new Schema<IDataPlan>(
  {
    provider: {
      type: Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
      index: true,
    },

    providerPlan: {
      type: Schema.Types.ObjectId,
      ref: "ProviderPlan",
      required: true,
    },

    providerMappings: {
      type: [ProviderMappingSchema],
      default: [],
    },

    network: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    dataType: {
      type: String,
      enum: [
        "DATA",
        "DATA_SHARE",
        "GIFTING",
        "AWOOF",
      ],
      default: "DATA",
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    validity: {
      type: String,
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    active: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

DataPlanSchema.index({
  provider: 1,
  network: 1,
  dataType: 1,
  active: 1,
  sortOrder: 1,
});

export default mongoose.model<IDataPlan>(
  "DataPlan",
  DataPlanSchema
);
